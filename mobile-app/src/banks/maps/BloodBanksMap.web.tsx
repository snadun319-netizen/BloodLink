import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BankMapProps, mappableBanks } from './mapModel';
import { GoogleMaps, loadGoogleMaps, WebMap, WebMarker } from './googleMaps.web';
import MapStatus from './MapStatus';

export default function BloodBanksMap({ banks, selectedId, onSelect }: BankMapProps) {
  const points = useMemo(() => mappableBanks(banks), [banks]);
  const element = useRef<HTMLDivElement>(null), map = useRef<WebMap | null>(null);
  const select = useRef(onSelect), previousSelection = useRef(selectedId);
  select.current = onSelect;
  const [google, setGoogle] = useState<GoogleMaps | null>(null), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setGoogle(null); setError('');
    if (!points.length) return;
    let live = true;
    const authFailure = () => setError('The map is unavailable right now. You can still open directions from the blood bank list.');
    window.addEventListener('bloodlink-mobile-map-error', authFailure);
    loadGoogleMaps().then(api => {
      if (!live || !element.current) return;
      map.current = new api.Map(element.current, { center: { lat: 7.8731, lng: 80.7718 }, zoom: 7,
        mapId: process.env.EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID',
        mapTypeControl: false, streetViewControl: false, fullscreenControl: true, gestureHandling: 'cooperative', maxZoom: 17 });
      setGoogle(api);
    }).catch(failure => { if (live) setError(failure.message); });
    return () => { live = false; window.removeEventListener('bloodlink-mobile-map-error', authFailure); map.current = null; };
  }, [attempt, points.length > 0]);
  const showAll = () => {
    if (!google || !map.current || !points.length) return;
    if (points.length === 1) { map.current.panTo({ lat: points[0].latitude, lng: points[0].longitude }); map.current.setZoom(13); return; }
    const bounds = new google.LatLngBounds();
    points.forEach(bank => bounds.extend({ lat: bank.latitude, lng: bank.longitude }));
    map.current.fitBounds(bounds, 45);
  };
  useEffect(() => {
    if (!google || !map.current) return;
    const listeners: { remove(): void }[] = [];
    const markers: WebMarker[] = points.map(bank => {
      const pin = document.createElement('div');
      pin.textContent = '+';
      Object.assign(pin.style, { width: '30px', height: '30px', borderRadius: '50%', border: '3px solid white',
        background: bank.id === selectedId ? '#D7193F' : '#2563EB', color: 'white', fontSize: '22px', lineHeight: '24px', textAlign: 'center', boxShadow: '0 2px 6px #0004' });
      const marker = new google.marker.AdvancedMarkerElement({ map: map.current, position: { lat: bank.latitude, lng: bank.longitude }, title: bank.name, content: pin, gmpClickable: true });
      const selectBank = () => select.current(bank.id);
      marker.addEventListener('gmp-click', selectBank);
      listeners.push({ remove: () => marker.removeEventListener('gmp-click', selectBank) });
      return marker;
    });
    return () => { listeners.forEach(listener => listener.remove()); markers.forEach(marker => { marker.map = null; }); };
  }, [google, points, selectedId]);
  useEffect(showAll, [google, points]);
  useEffect(() => {
    if (previousSelection.current === selectedId) return;
    previousSelection.current = selectedId;
    const bank = points.find(point => point.id === selectedId);
    if (bank && map.current) { map.current.panTo({ lat: bank.latitude, lng: bank.longitude }); map.current.setZoom(13); }
  }, [selectedId, points]);
  if (!points.length) return <MapStatus message={banks.length ? 'These blood banks have no saved map locations yet. Their contact details are listed below.' : 'No blood banks match these filters.'} />;
  return <View style={styles.fill}>
    <div ref={element} aria-label="Blood bank map" style={{ height: '100%', width: '100%' }} />
    {google && !error && <Pressable accessibilityRole="button" accessibilityLabel="Show all blood banks on the map" style={styles.showAll} onPress={showAll}><Text style={styles.showAllText}>Show all banks</Text></Pressable>}
    {(!google || !!error) && <MapStatus loading={!error} message={error || 'Loading blood bank map…'} onRetry={error ? () => { setGoogle(null); setError(''); setAttempt(n => n + 1); } : undefined} />}
  </View>;
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  showAll: { position: 'absolute', top: 12, left: 12, minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#FFFFFF', borderRadius: 10 },
  showAllText: { fontSize: 12, fontWeight: '700', color: '#334155' },
});

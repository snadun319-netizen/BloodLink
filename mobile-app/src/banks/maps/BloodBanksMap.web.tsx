import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BankMapProps, mappableBanks } from './mapModel';
import { GoogleMaps, loadGoogleMaps, WebMap, WebMarker } from './googleMaps.web';
import MapStatus from './MapStatus';
import { colors } from '../../theme/colors';

function createBankPin(selected: boolean) {
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const pin = document.createElement('div');
  const icon = document.createElementNS(svgNamespace, 'svg');
  icon.setAttribute('viewBox', '0 0 36 44');
  icon.setAttribute('width', '36');
  icon.setAttribute('height', '44');
  icon.setAttribute('aria-hidden', 'true');

  const outline = document.createElementNS(svgNamespace, 'path');
  outline.setAttribute('d', 'M18 2a16 16 0 0 1 16 16c0 10-10 19-16 24C12 37 2 28 2 18A16 16 0 0 1 18 2Z');
  outline.setAttribute('fill', selected ? colors.primaryDark : colors.textPrimary);
  outline.setAttribute('stroke', colors.textWhite);
  outline.setAttribute('stroke-width', '2.5');
  outline.setAttribute('stroke-linejoin', 'round');

  const drop = document.createElementNS(svgNamespace, 'path');
  drop.setAttribute('d', 'M18 8c-2.6 4-7 8.1-7 12.1a7 7 0 1 0 14 0C25 16.1 20.6 12 18 8Z');
  drop.setAttribute('fill', colors.textWhite);
  icon.append(outline, drop);
  pin.style.cssText = 'width:36px;height:44px;display:flex;filter:drop-shadow(0 2px 3px #0005)';
  pin.append(icon);
  return pin;
}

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
      const pin = createBankPin(bank.id === selectedId);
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

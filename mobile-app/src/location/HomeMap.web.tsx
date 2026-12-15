import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { loadGoogleMaps } from '../banks/maps/googleMaps.web';
import { HomeMapProps, isHomePoint } from './homeLocation';
import { HomeSearchResult, HomeSearchSDK, searchHomeAddress } from './searchHomeAddress';

type Point = { lat: number; lng: number };
type MapEvent = { latLng?: { lat(): number; lng(): number }; stop?: () => void };
type Listener = { remove(): void };
type MapInstance = { panTo(point: Point): void; setZoom(zoom: number): void; addListener(name: string, fn: (event: MapEvent) => void): Listener };
type Marker = { position: Point | null; map: MapInstance | null; addListener(name: string, fn: (event: MapEvent) => void): Listener };
type HomeSDK = HomeSearchSDK & {
  Map: new (host: HTMLElement, options: object) => MapInstance;
  marker: { AdvancedMarkerElement: new (options: object) => Marker };
};

export default function HomeMap({ address, district, latitude, longitude, onChoose, disabled }: HomeMapProps) {
  const host = useRef<HTMLDivElement>(null), map = useRef<MapInstance | null>(null), marker = useRef<Marker | null>(null);
  const sdk = useRef<HomeSDK | null>(null), choose = useRef(onChoose), disabledRef = useRef(disabled);
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [results, setResults] = useState<HomeSearchResult[]>([]), [attempt, setAttempt] = useState(0);
  const serial = useRef(0), initial = useRef({ latitude, longitude });
  const currentPoint = useRef({ latitude, longitude }); currentPoint.current = { latitude, longitude };
  choose.current = onChoose; disabledRef.current = disabled;
  useEffect(() => { serial.current++; setResults([]); setBusy(false); }, [address, district]);
  useEffect(() => {
    let active = true; const listeners: Listener[] = [];
    setReady(false); setError('');
    const authFailure = () => { if (active) { setReady(false); setError('The map could not authorize its key. Please try again later.'); } };
    window.addEventListener('bloodlink-mobile-map-error', authFailure);
    void loadGoogleMaps().then(raw => {
      if (!active || !host.current) return;
      const api = raw as unknown as HomeSDK; sdk.current = api;
      const p = initial.current, point = isHomePoint(p.latitude, p.longitude) ? { lat: p.latitude!, lng: p.longitude! } : null;
      map.current = new api.Map(host.current, { center: point || { lat: 7.8731, lng: 80.7718 }, zoom: point ? 16 : 7,
        mapId: process.env.EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID', streetViewControl: false, mapTypeControl: false, fullscreenControl: false, gestureHandling: 'cooperative' });
      marker.current = new api.marker.AdvancedMarkerElement({ map: map.current, position: point || undefined, title: 'Your home pin', gmpDraggable: true });
      const select = (event: MapEvent) => {
        if (disabledRef.current || !event.latLng) return;
        event.stop?.(); const lat = event.latLng.lat(), lng = event.latLng.lng();
        if (!isHomePoint(lat, lng)) {
          const previous = currentPoint.current;
          if (marker.current) marker.current.position = isHomePoint(previous.latitude, previous.longitude) ? { lat: previous.latitude!, lng: previous.longitude! } : null;
          setError('Choose a home location in Sri Lanka.'); return;
        }
        serial.current++; setBusy(false); setResults([]); setError(''); choose.current(lat, lng);
      };
      listeners.push(map.current.addListener('click', select), marker.current.addListener('dragend', select));
      setReady(true);
    }).catch(() => { if (active) setError('The home map could not load. Check your connection and try again.'); });
    return () => { active = false; serial.current++; listeners.forEach(listener => listener.remove());
      window.removeEventListener('bloodlink-mobile-map-error', authFailure);
      if (marker.current) marker.current.map = null; marker.current = null; map.current = null; sdk.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    if (!ready || !isHomePoint(latitude, longitude)) return;
    const point = { lat: latitude!, lng: longitude! };
    if (marker.current) marker.current.position = point;
    map.current?.panTo(point); map.current?.setZoom(16);
  }, [latitude, longitude, ready]);
  async function search() {
    if (!sdk.current || !address.trim() || busy || disabled) return;
    const current = ++serial.current; setBusy(true); setError(''); setResults([]);
    try {
      const found = await searchHomeAddress(sdk.current, address);
      if (current !== serial.current || disabledRef.current) return;
      setResults(found);
      if (found.length) {
        const location = found[0].geometry.location;
        choose.current(location.lat(), location.lng());
      }
      if (!found.length) setError('No address found. Try your street or nearby town, or select your home directly on the map.');
    } catch { if (current === serial.current) setError('Address search is unavailable. You can still zoom in and place your home pin on the map.'); }
    finally { if (current === serial.current) setBusy(false); }
  }
  return <View style={{ gap: 8 }}>
    <Pressable accessibilityRole="button" disabled={!ready || busy || disabled || address.trim().length < 3} onPress={() => void search()}
      style={{ padding: 12, borderRadius: 10, backgroundColor: '#F1F5F9', opacity: !ready || disabled ? 0.5 : 1 }}>
      <Text style={{ color: '#0F172A', fontWeight: '600' }}>{busy ? 'Finding address…' : 'Find address on map'}</Text>
    </Pressable>
    {results.length > 0 && <Text accessibilityLiveRegion="polite" style={{ color: '#475569', fontSize: 12 }}>Showing the first result. Choose another result or move the pin before confirming.</Text>}
    {results.map(result => <Pressable key={result.place_id} accessibilityRole="button" accessibilityLabel={`Choose home address: ${result.formatted_address}`} disabled={disabled} onPress={() => {
      setResults([]); setError(''); onChoose(result.geometry.location.lat(), result.geometry.location.lng());
    }} style={{ padding: 12, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10 }}>
      <Text style={{ color: '#0F172A' }}>{result.formatted_address}</Text>
    </Pressable>)}
    <div ref={host} aria-label="Select your home on the map" style={{ height: 260, width: '100%', borderRadius: 12, background: '#F1F5F9' }} />
    {!ready && !error && <Text style={{ color: '#475569' }}>Loading home map…</Text>}
    {!!error && <Text accessibilityRole="alert" style={{ color: '#961426' }}>{error}</Text>}
    {!ready && !!error && <Pressable accessibilityRole="button" onPress={() => setAttempt(n => n + 1)}><Text style={{ color: '#961426' }}>Retry home map</Text></Pressable>}
    {ready && <Text style={{ fontSize: 12, color: '#475569' }}>Choose an address result or tap the map. Drag the pin to your home.</Text>}
  </View>;
}

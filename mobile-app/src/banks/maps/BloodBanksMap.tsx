import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { BankMapProps, banksRegion, mappableBanks } from './mapModel';
import MapStatus from './MapStatus';

export default function BloodBanksMap({ banks, selectedId, onSelect }: BankMapProps) {
  const points = useMemo(() => mappableBanks(banks), [banks]);
  const map = useRef<MapView>(null);
  const previousSelection = useRef(selectedId);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const extra = Constants.expoConfig?.extra;
  const expoGo = Constants.executionEnvironment === 'storeClient';
  const configured = Platform.OS !== 'android' || expoGo || !!extra?.googleMapsAndroidConfigured;
  const google = Platform.OS === 'android' || (!expoGo && !!extra?.googleMapsIosConfigured);
  useEffect(() => {
    if (!points.length) { setReady(false); setFailed(false); }
  }, [points.length === 0]);
  useEffect(() => {
    if (ready || !points.length || !configured) return;
    const timeout = setTimeout(() => setFailed(true), 20000);
    return () => clearTimeout(timeout);
  }, [ready, points.length, configured, attempt]);
  useEffect(() => {
    if (ready) map.current?.animateToRegion(banksRegion(points), 400);
  }, [ready, points]);
  useEffect(() => {
    if (previousSelection.current === selectedId) return;
    previousSelection.current = selectedId;
    const selected = points.find(bank => bank.id === selectedId);
    if (ready && selected) map.current?.animateToRegion(banksRegion([selected]), 400);
  }, [ready, selectedId, points]);
  if (!points.length) return <MapStatus message={banks.length ? 'These blood banks have no saved map locations yet. Their contact details are listed below.' : 'No blood banks match these filters.'} />;
  if (!configured) return <MapStatus message="The map is unavailable in this version of the app. You can still open directions from a blood bank’s details." />;
  return <View style={styles.fill}>
    <MapView key={attempt} ref={map} style={styles.fill} provider={google ? PROVIDER_GOOGLE : undefined}
      initialRegion={banksRegion(points)} onMapReady={() => { setFailed(false); setReady(true); }}
      mapType="standard" showsCompass showsScale zoomEnabled scrollEnabled rotateEnabled zoomControlEnabled
      toolbarEnabled={false} showsMyLocationButton={false} moveOnMarkerPress={false}>
      {points.map(bank => <Marker key={bank.id} coordinate={{ latitude: bank.latitude, longitude: bank.longitude }}
        title={bank.name} description={[bank.district, bank.address].filter(Boolean).join(' · ')}
        pinColor={bank.id === selectedId ? '#D7193F' : '#2563EB'} onPress={() => onSelect(bank.id)} />)}
    </MapView>
    {ready && <Pressable accessibilityRole="button" accessibilityLabel="Show all blood banks on the map" style={styles.showAll} onPress={() => map.current?.animateToRegion(banksRegion(points), 400)}><Text style={styles.showAllText}>Show all banks</Text></Pressable>}
    {!ready && <MapStatus loading={!failed} message={failed ? 'The map could not load. Check your connection and try again.' : 'Loading blood bank map…'} onRetry={failed ? () => { setReady(false); setFailed(false); setAttempt(n => n + 1); } : undefined} />}
  </View>;
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  showAll: { position: 'absolute', top: 12, left: 12, minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#FFFFFF', borderRadius: 10, elevation: 3 },
  showAllText: { fontSize: 12, fontWeight: '700', color: '#334155' },
});

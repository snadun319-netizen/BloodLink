import React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import HomeMap from './HomeMap';
import { HomeLocationValue, isHomePoint } from './homeLocation';

export default function HomeLocationFields({ value, onChange, district, disabled = false }: {
  value: HomeLocationValue; onChange: (value: HomeLocationValue) => void; district?: string; disabled?: boolean;
}) {
  const canConfirm = value.address.trim().length >= 5 && isHomePoint(value.latitude, value.longitude);
  return <View style={{ gap: 10, marginVertical: 16 }}>
    <Text style={{ fontSize: 16, fontWeight: '700', color: '#0F172A' }}>Home location</Text>
    <Text style={{ fontSize: 13, lineHeight: 19, color: '#475569' }}>Enter the address where you usually live, then confirm its pin. This is your fallback for nearby matching. You can separately choose temporary current-position sharing in Profile.</Text>
    <TextInput value={value.address} onChangeText={address => onChange({ ...value, address, confirmed: false })}
      placeholder="House number, street, village or town" accessibilityLabel="Home address" multiline maxLength={2000} editable={!disabled}
      style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, padding: 12, color: '#0F172A', backgroundColor: '#FFFFFF', minHeight: 64 }} />
    <HomeMap address={value.address} district={district} latitude={value.latitude} longitude={value.longitude} disabled={disabled}
      onChoose={(latitude, longitude) => onChange({ ...value, latitude, longitude, confirmed: false })} />
    <Text style={{ color: '#475569', fontSize: 12 }}>Search results may be approximate. Move the pin to your home before confirming. Your registered district will not change automatically.</Text>
    <Pressable accessibilityRole="button" disabled={!canConfirm || disabled} onPress={() => onChange({ ...value, confirmed: true })}
      style={{ padding: 13, borderRadius: 12, alignItems: 'center', backgroundColor: value.confirmed ? '#166534' : '#961426', opacity: !canConfirm || disabled ? 0.5 : 1 }}>
      <Text style={{ color: 'white', fontWeight: '700' }}>{value.confirmed ? 'Home location confirmed' : 'Confirm home location'}</Text>
    </Pressable>
    <Text accessibilityLiveRegion="polite" style={{ color: value.confirmed ? '#166534' : '#475569', fontSize: 12 }}>
      {value.confirmed ? 'Your confirmed location will be saved when you continue or save changes.' : 'Type your address and select a home pin to confirm.'}
    </Text>
  </View>;
}

import React from 'react';
import { Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useLanguage } from '../i18n';
import { HomeMapProps, isHomePoint } from './homeLocation';

export default function HomeMap({ latitude, longitude, onChoose, disabled }: HomeMapProps) {
  const { t } = useLanguage();
  const point = isHomePoint(latitude, longitude) ? { latitude: latitude!, longitude: longitude! } : null;
  return <View style={{ gap: 8 }}>
    <Text style={{ color: '#475569', fontSize: 13 }}>{t('homeLocation.nativeMapHint')}</Text>
    <MapView style={{ height: 260, borderRadius: 12 }} showsUserLocation={false}
      initialRegion={{ latitude: point?.latitude ?? 7.8731, longitude: point?.longitude ?? 80.7718, latitudeDelta: point ? 0.03 : 4.5, longitudeDelta: point ? 0.03 : 4.5 }}
      onPress={event => { const p = event.nativeEvent.coordinate; if (!disabled && isHomePoint(p.latitude, p.longitude)) onChoose(p.latitude, p.longitude); }}>
      {point && <Marker coordinate={point} draggable={!disabled} title={t('homeLocation.pinTitle')} onDragEnd={event => {
        const p = event.nativeEvent.coordinate; if (!disabled && isHomePoint(p.latitude, p.longitude)) onChoose(p.latitude, p.longitude);
      }} />}
    </MapView>
  </View>;
}

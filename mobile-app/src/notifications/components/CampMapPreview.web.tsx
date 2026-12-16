import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { loadGoogleMaps } from '../../banks/maps/googleMaps.web';
import { useLanguage } from '../../i18n';
import { notificationColors as colors } from './notificationPresentation';

interface Props {
  latitude: number;
  longitude: number;
  title: string;
}

export function CampMapPreview({ latitude, longitude, title }: Props) {
  const { t } = useLanguage();
  const host = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    let active = true;
    void loadGoogleMaps()
      .then((raw) => {
        if (!active || !host.current) return;
        const api = raw as unknown as {
          Map: new (el: HTMLElement, opts: object) => object;
          marker: { AdvancedMarkerElement: new (opts: object) => { map: object | null } };
        };
        const point = { lat: latitude, lng: longitude };
        const map = new api.Map(host.current, {
          center: point,
          zoom: 15,
          mapId: process.env.EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID',
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          gestureHandling: 'cooperative',
        });
        new api.marker.AdvancedMarkerElement({ map, position: point, title });
      })
      .catch(() => {
        if (active) setFallback(true);
      });
    return () => {
      active = false;
    };
  }, [latitude, longitude, title]);

  if (fallback) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackText}>
          {t('campModal.campPin', { lat: latitude.toFixed(5), lng: longitude.toFixed(5) })}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <div ref={host} style={{ width: '100%', height: '100%' }} aria-label={t('campModal.mapA11y', { title })} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 170,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  fallback: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fallbackText: {
    fontSize: 13,
    color: colors.textMuted,
  },
});

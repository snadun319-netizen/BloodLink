import React from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

interface Props {
  latitude: number;
  longitude: number;
  title: string;
}

export function CampMapPreview({ latitude, longitude, title }: Props) {
  const coordinate = { latitude, longitude };
  return (
    <View style={styles.wrap}>
      <MapView
        style={styles.map}
        showsUserLocation={false}
        scrollEnabled={false}
        zoomEnabled={false}
        initialRegion={{
          latitude,
          longitude,
          latitudeDelta: 0.015,
          longitudeDelta: 0.015,
        }}
      >
        <Marker coordinate={coordinate} title={title} />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 170,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E3E6E8',
  },
  map: {
    flex: 1,
  },
});

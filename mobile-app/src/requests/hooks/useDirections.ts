import { useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { bankDirectionsUrl, validPin } from '../utils/directions';

type Destination = Parameters<typeof bankDirectionsUrl>[0];
const permissionMessage = 'Allow precise location in your phone or browser settings, then tap Directions again.';
const retryMessage = 'Could not get your current location. Turn on location services and try Directions again.';
class LocationProblem extends Error {}

export async function currentPosition() {
  if (Platform.OS === 'web') {
    if (!navigator.geolocation) throw new LocationProblem('Open BloodLink over HTTPS or localhost and allow location access.');
    return new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, error => reject(new LocationProblem(error.code === 1 ? permissionMessage : retryMessage)),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    });
  }
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new LocationProblem(permissionMessage);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new LocationProblem(retryMessage)), 20000); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function useDirections(destination: Destination) {
  const [locating, setLocating] = useState(false);
  const [directionsError, setDirectionsError] = useState<string | null>(null);
  const pending = useRef<symbol | null>(null);
  useEffect(() => {
    setLocating(false);
    setDirectionsError(null);
    return () => { pending.current = null; };
  }, [destination?.latitude, destination?.longitude]);

  const handleOpenDirections = async () => {
    if (pending.current) return;
    if (!validPin(destination)) {
      setDirectionsError('This bank has no map pin. Please contact the bank for directions.');
      return;
    }
    const request = Symbol();
    pending.current = request;
    setLocating(true);
    setDirectionsError(null);
    try {
      const { coords, timestamp } = await currentPosition();
      if (pending.current !== request) return;
      const url = bankDirectionsUrl(destination, coords);
      if (!url || !Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > 30000
        || coords.accuracy == null || !Number.isFinite(coords.accuracy) || coords.accuracy < 0 || coords.accuracy > 100) {
        setDirectionsError('Your location is too approximate. Enable precise location or move outdoors and try again.');
        return;
      }
      try {
        if (Platform.OS === 'web') window.open(url, '_self');
        else await Linking.openURL(url);
      } catch {
        if (pending.current === request) setDirectionsError('Could not open Google Maps. Try again or call the bank.');
      }
    } catch (error) {
      if (pending.current === request) setDirectionsError(error instanceof LocationProblem ? error.message : retryMessage);
    } finally {
      if (pending.current === request) {
        pending.current = null;
        setLocating(false);
      }
    }
  };
  return { locating, directionsError, handleOpenDirections };
}

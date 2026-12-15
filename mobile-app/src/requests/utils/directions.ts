type Pin = { latitude: number; longitude: number };

export function validPin(location: Pin | null | undefined): location is Pin {
  if (!location || typeof location.latitude !== 'number' || typeof location.longitude !== 'number'
    || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)
    || Math.abs(location.latitude) > 90 || Math.abs(location.longitude) > 180) return false;
  return true;
}

export function bankDirectionsUrl(destination: Pin | null | undefined, origin: Pin): string | null {
  if (!validPin(destination) || !validPin(origin)) return null;
  const encode = (pin: Pin) => encodeURIComponent(`${pin.latitude},${pin.longitude}`);
  return `https://www.google.com/maps/dir/?api=1&origin=${encode(origin)}&destination=${encode(destination)}&travelmode=driving&dir_action=navigate`;
}

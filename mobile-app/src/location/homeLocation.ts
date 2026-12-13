export type HomeLocationValue = {
  address: string;
  latitude: number | null;
  longitude: number | null;
  confirmed: boolean;
};

export function isHomePoint(latitude: unknown, longitude: unknown): boolean {
  return typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= 5.7 && latitude <= 10
    && typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= 79 && longitude <= 82.2;
}

export function isConfirmedHome(value: HomeLocationValue): boolean {
  return value.confirmed && value.address.trim().length >= 5 && value.address.trim().length <= 2000
    && isHomePoint(value.latitude, value.longitude);
}

export type HomeMapProps = {
  address: string;
  district?: string;
  latitude: number | null;
  longitude: number | null;
  disabled?: boolean;
  onChoose: (latitude: number, longitude: number) => void;
};

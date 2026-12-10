import type { BloodBank } from '../types/banks';

export type MappedBank = BloodBank & { latitude: number; longitude: number };
export interface BankMapProps {
  banks: BloodBank[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}
export const SRI_LANKA_REGION = { latitude: 7.8731, longitude: 80.7718, latitudeDelta: 5.2, longitudeDelta: 3.6 };

export function mappableBanks(banks: BloodBank[]): MappedBank[] {
  return banks.filter((bank): bank is MappedBank => typeof bank.latitude === 'number' && typeof bank.longitude === 'number'
    && Number.isFinite(bank.latitude) && Number.isFinite(bank.longitude)
    && Math.abs(bank.latitude) <= 90 && Math.abs(bank.longitude) <= 180);
}

export function banksRegion(banks: MappedBank[]) {
  if (!banks.length) return SRI_LANKA_REGION;
  const latitudes = banks.map(bank => bank.latitude), longitudes = banks.map(bank => bank.longitude);
  const south = Math.min(...latitudes), north = Math.max(...latitudes);
  const west = Math.min(...longitudes), east = Math.max(...longitudes);
  return { latitude: (south + north) / 2, longitude: (west + east) / 2,
    latitudeDelta: Math.max(0.025, (north - south) * 1.3), longitudeDelta: Math.max(0.025, (east - west) * 1.3) };
}

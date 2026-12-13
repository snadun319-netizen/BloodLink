import { HttpError } from '../transaction';

/** Explicit donor confirmation, never an inferred home address or GPS fix. */
export function confirmedHomeLocation(body: Record<string, unknown>) {
  if (body.homeLocationConfirmed !== true) throw new HttpError(400, 'Confirm your home location on the map');
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  if (address.length < 5 || address.length > 2000) throw new HttpError(400, 'Enter your home address (5–2000 characters)');
  const { latitude, longitude } = body;
  if (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < 5.7 || latitude > 10
    || typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < 79 || longitude > 82.2) {
    throw new HttpError(400, 'Choose a home location in Sri Lanka');
  }
  return { address, latitude, longitude };
}

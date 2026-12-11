// Testing bypass: keep the interval calculation and original checks in place,
// but do not enforce them during local development unless explicitly enabled.
// Production and security tests always enforce acceptance/collection restrictions.
export function donationIntervalEnforced(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test'
    || process.env.ENFORCE_DONATION_INTERVAL === 'true';
}

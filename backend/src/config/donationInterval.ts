// NBTS states "Minimum 4 months between donations". Calendar-month policy is
// the default reminder interpretation; clinical deployment sign-off is pending.
// PostgreSQL date + interval clamps to the last day of a shorter target month.
export function donationInterval(): string {
  const raw = process.env.DONATION_INTERVAL_DAYS;
  if (raw !== undefined) {
    const days = Number(raw);
    if (!raw.trim() || !Number.isInteger(days) || days < 1 || days > 730) {
      throw new Error('Invalid DONATION_INTERVAL_DAYS');
    }
    return `${days} days`;
  }
  const rawMonths = process.env.DONATION_INTERVAL_MONTHS ?? '4';
  const months = Number(rawMonths);
  if (!rawMonths.trim() || !Number.isInteger(months) || months < 1 || months > 24) {
    throw new Error('Invalid DONATION_INTERVAL_MONTHS');
  }
  return `${months} months`;
}

export function donationIntervalLabel(): string {
  return donationInterval() + ' between whole-blood donations';
}

// Local testing bypass. Production and security tests always enforce the policy.
export function donationIntervalEnforced(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test'
    || process.env.ENFORCE_DONATION_INTERVAL === 'true';
}

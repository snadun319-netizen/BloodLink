// Reminder only. The backend supplies the authoritative next eligible date.
export const PATIENTS_PER_DONATION = 3;
export interface EligibilityResult {
  eligible: boolean;
  nextEligibleDate: Date | null;
  daysRemaining: number;
}
export function getEligibility(nextEligibleDate: string | null, now: Date = new Date()): EligibilityResult {
  if (!nextEligibleDate) return { eligible: true, nextEligibleDate: null, daysRemaining: 0 };
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nextEligibleDate);
  if (!match) return { eligible: false, nextEligibleDate: null, daysRemaining: 0 };
  const [, year, month, day] = match.map(Number);
  const next = new Date(Date.UTC(year, month - 1, day));
  if (next.getUTCFullYear() !== year || next.getUTCMonth() !== month - 1 || next.getUTCDate() !== day) {
    return { eligible: false, nextEligibleDate: null, daysRemaining: 0 };
  }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const days = Math.round((next.getTime() - Date.parse(today + 'T00:00:00Z')) / 86400000);
  return { eligible: days <= 0, nextEligibleDate: next, daysRemaining: Math.max(0, days) };
}
export function estimateLivesSaved(totalDonations: number): number {
  return totalDonations * PATIENTS_PER_DONATION;
}

export const COLOMBO_TIMEZONE = 'Asia/Colombo';

// PostgreSQL expressions anchored to Sri Lankan local calendar date (UTC+05:30).
export const SQL_COLOMBO_TODAY = "(NOW() AT TIME ZONE 'Asia/Colombo')::date";
export const SQL_COLOMBO_MONTH_START = "date_trunc('month', NOW() AT TIME ZONE 'Asia/Colombo')::date";

const colomboDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: COLOMBO_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const colomboDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: COLOMBO_TIMEZONE,
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Returns the current calendar date (YYYY-MM-DD) in Asia/Colombo (UTC+05:30),
 * independent of the host OS or Node.js process timezone.
 */
export function colomboToday(now: Date = new Date()): string {
  return colomboDateFormatter.format(now);
}

/**
 * Converts a Date or timestamp string to a YYYY-MM-DD calendar date in Asia/Colombo.
 * Pure YYYY-MM-DD strings are returned unchanged without timezone shifting.
 */
export function toColomboDateString(input: Date | string): string {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return input;
  }
  const d = typeof input === 'string' ? new Date(input) : input;
  return colomboDateFormatter.format(d);
}

/**
 * Formats an instant explicitly in Asia/Colombo for human-readable audit/PDF output.
 */
export function formatColomboDateTime(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  return `${colomboDateTimeFormatter.format(d)} (Asia/Colombo)`;
}

/**
 * Strictly validates a YYYY-MM-DD calendar date using UTC calendar components
 * without shifting across local timezones.
 */
export function isValidCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return utc.getUTCFullYear() === y && utc.getUTCMonth() === m - 1 && utc.getUTCDate() === d;
}

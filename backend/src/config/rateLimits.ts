// Local development is unrestricted by default. Security tests can opt back in.
// Production always enforces limits, including when a development override leaks.
export function rateLimitsEnabled(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test'
    || process.env.RATE_LIMITS_ENABLED === 'true';
}

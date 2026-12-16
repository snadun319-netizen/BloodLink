import type { AlertRequestItem } from '../types/requests';

export function requestProgress(total: number, collected?: number) {
  if (
    !Number.isSafeInteger(total) ||
    total <= 0 ||
    collected == null ||
    !Number.isSafeInteger(collected) ||
    collected < 0
  )
    return null;
  return {
    remaining: Math.max(0, total - collected),
    percent: Math.min(100, (collected / total) * 100),
    collected,
  };
}

export function unavailableReason(request: AlertRequestItem) {
  const progress = requestProgress(request.unitsNeeded, request.collectedUnits);
  if (request.status === 'Fulfilled' || progress?.remaining === 0)
    return 'This request has been fulfilled.';
  if (request.status === 'Cancelled') return 'This request has been cancelled.';
  if (
    request.status === 'Expired' ||
    (request.expiresAt && Date.parse(request.expiresAt) <= Date.now())
  )
    return 'This request has expired.';
  if (request.status && request.status !== 'Active')
    return 'This request is no longer accepting responses.';
  return null;
}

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

export function unavailableReason(request: AlertRequestItem, locale: 'en' | 'si' = 'en') {
  const progress = requestProgress(request.unitsNeeded, request.collectedUnits);
  if (request.status === 'Fulfilled' || progress?.remaining === 0)
    return locale === 'si' ? 'මෙම රුධිර ඉල්ලීම සම්පූර්ණ වී ඇත.' : 'This request has been fulfilled.';
  if (request.status === 'Cancelled')
    return locale === 'si' ? 'මෙම රුධිර ඉල්ලීම අවලංගු කර ඇත.' : 'This request has been cancelled.';
  if (
    request.status === 'Expired' ||
    (request.expiresAt && Date.parse(request.expiresAt) <= Date.now())
  )
    return locale === 'si' ? 'මෙම රුධිර ඉල්ලීම කල් ඉකුත් වී ඇත.' : 'This request has expired.';
  if (request.status && request.status !== 'Active')
    return locale === 'si'
      ? 'මෙම රුධිර ඉල්ලීම සඳහා තවදුරටත් ප්‍රතිචාර භාරගනු නොලැබේ.'
      : 'This request is no longer accepting responses.';
  return null;
}

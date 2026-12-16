// src/notifications/utils/timeAgo.ts
// 12m ago / 2h ago / Yesterday / 2d ago
export function timeAgo(iso: string, now: Date = new Date()): string {
  const diffMs = Math.max(0, now.getTime() - new Date(iso).getTime());
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
}
const colombo = { timeZone: 'Asia/Colombo' };
const calendar = new Intl.DateTimeFormat('en-CA', {
  ...colombo,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const clock = new Intl.DateTimeFormat('en-GB', {
  ...colombo,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const date = new Intl.DateTimeFormat('en-GB', {
  ...colombo,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function inboxTime(iso: string, now: Date) {
  const sent = new Date(iso);
  if (!Number.isFinite(sent.getTime())) return { section: 'Undated', label: 'Time unavailable' };
  const day = calendar.format(sent);
  if (day === calendar.format(now))
    return { section: 'Today', label: sent > now ? clock.format(sent) : timeAgo(iso, now) };
  if (day === calendar.format(now.getTime() - 86400000))
    return { section: 'Yesterday', label: clock.format(sent) };
  return { section: sent > now ? 'Dated updates' : 'Earlier', label: date.format(sent) };
}

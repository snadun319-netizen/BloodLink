// src/notifications/utils/timeAgo.ts
// 12m ago / 2h ago / Yesterday / 2d ago
export function timeAgo(iso: string, now: Date = new Date(), locale: 'en' | 'si' = 'en'): string {
  const diffMs = Math.max(0, now.getTime() - new Date(iso).getTime());
  const minutes = Math.floor(diffMs / 60000);
  if (locale === 'si') {
    if (minutes < 1) return 'දැන්';
    if (minutes < 60) return `මිනිත්තු ${minutes} කට පෙර`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `පැය ${hours} කට පෙර`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'ඊයේ';
    return `දින ${days} කට පෙර`;
  }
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
const monthsSi = ['ජන', 'පෙබ', 'මාර්තු', 'අප්‍රේල්', 'මැයි', 'ජූනි', 'ජූලි', 'අගෝ', 'සැප්', 'ඔක්', 'නොවැ', 'දෙසැ'];

function formatDateSi(sent: Date): string {
  const [y, m, d] = calendar.format(sent).split('-').map(Number);
  return `${y} ${monthsSi[m - 1]} ${d}`;
}

export function inboxTime(iso: string, now: Date, locale: 'en' | 'si' = 'en') {
  const sent = new Date(iso);
  if (!Number.isFinite(sent.getTime())) {
    return locale === 'si'
      ? { section: 'දිනයක් රහිත', label: 'වේලාව ලබාගත නොහැක' }
      : { section: 'Undated', label: 'Time unavailable' };
  }
  const day = calendar.format(sent);
  if (day === calendar.format(now))
    return {
      section: locale === 'si' ? 'අද' : 'Today',
      label: sent > now ? clock.format(sent) : timeAgo(iso, now, locale),
    };
  if (day === calendar.format(now.getTime() - 86400000))
    return {
      section: locale === 'si' ? 'ඊයේ' : 'Yesterday',
      label: clock.format(sent),
    };
  if (locale === 'si') {
    return {
      section: sent > now ? 'දින සටහන් කළ යාවත්කාලීන' : 'පෙර දැනුම්දීම්',
      label: formatDateSi(sent),
    };
  }
  return { section: sent > now ? 'Dated updates' : 'Earlier', label: date.format(sent) };
}

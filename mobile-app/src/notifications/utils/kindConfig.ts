import type { NotificationCategory } from '../types/notifications';

export const FILTERS: { key: 'all' | NotificationCategory; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'urgent', label: 'Requests' },
  { key: 'doctor', label: 'Health' },
  { key: 'system', label: 'Updates' },
];

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  clearNotification,
  clearAllNotifications,
} from '../services/notificationsService';
import { AppNotification } from '../types/notifications';
import { useForegroundRefresh } from '../../hooks/useForegroundRefresh';
import { useDonorActivity } from '../../context/DonorActivityContext';

const pageSize = 25;

export function useNotifications() {
  const { data, refresh: refreshActivity } = useDonorActivity();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readError, setReadError] = useState('');
  const [clearing, setClearing] = useState(false);
  const [readingAll, setReadingAll] = useState(false);
  const [cursor, setCursor] = useState<number>();
  const lastPage = useRef<number | undefined>(undefined);
  const [failedPage, setFailedPage] = useState<number>();
  const inFlight = useRef(false);
  const clearInProgress = useRef(false);
  const reads = useRef(new Set<string>());
  const allPending = useRef(false);
  const clearedIds = useRef(new Set<string>());
  const clearedThrough = useRef(0);
  const isVisible = useCallback(
    (n: AppNotification) => !clearedIds.current.has(n.id) && Number(n.id) > clearedThrough.current,
    [],
  );

  const load = useCallback(
    async (mode: 'initial' | 'background' | 'refresh' | 'more', before?: number) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setRefreshing(mode === 'refresh');
      setLoadingMore(mode === 'more');
      try {
        const loaded = await fetchNotifications(before, pageSize + 1);
        // The API cursor follows ID order even if delivery timestamps differ.
        const page = loaded.sort((a, b) => Number(b.id) - Number(a.id)).slice(0, pageSize);
        const oldest = Math.min(...page.map((n) => Number(n.id)));
        const more = loaded.length > pageSize;
        setItems((previous) => {
          // Refresh only the newest page. Preserve pages already opened by the donor.
          const retained = before
            ? previous
            : more
              ? previous.filter((n) => Number(n.id) < oldest)
              : [];
          const merged = new Map(retained.map((n) => [n.id, n]));
          const read = new Set(previous.filter((n) => n.isRead).map((n) => n.id));
          for (const n of page) merged.set(n.id, read.has(n.id) ? { ...n, isRead: true } : n);
          return [...merged.values()]
            .filter(isVisible)
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        });
        if (!more && page.length) lastPage.current = oldest;
        if (more && lastPage.current && oldest < lastPage.current) lastPage.current = undefined;
        const hasMore = more && lastPage.current === undefined && oldest > clearedThrough.current;
        setCursor((previous) => (hasMore ? Math.min(oldest, previous ?? Infinity) : undefined));
        setFailedPage(undefined);
        setError(null);
      } catch (e) {
        setFailedPage(before);
        setError(e instanceof Error ? e.message : 'Could not load notifications. Try again.');
      } finally {
        inFlight.current = false;
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [isVisible],
  );
  useEffect(() => {
    void load('initial');
  }, [load]);
  useForegroundRefresh(() => load('background'));

  const localUnread = items.filter((n) => !n.isRead).length;
  const unreadCount = readingAll
    ? 0
    : cursor
      ? Math.max(localUnread, data?.unreadNotificationsCount ?? 0)
      : localUnread;

  async function markRead(id: string) {
    if (allPending.current || reads.current.has(id) || !items.some((n) => n.id === id && !n.isRead))
      return;
    reads.current.add(id);
    setReadError('');
    try {
      await markNotificationRead(id);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      void refreshActivity();
    } catch {
      setReadError('Could not mark this notification as read. Open it again to retry.');
    } finally {
      reads.current.delete(id);
    }
  }
  async function markAllRead() {
    if (!unreadCount || allPending.current) return;
    allPending.current = true;
    setReadingAll(true);
    setReadError('');
    try {
      await markAllNotificationsRead();
      const ids = new Set(items.map((n) => n.id));
      setItems((prev) => prev.map((n) => (ids.has(n.id) ? { ...n, isRead: true } : n)));
      await refreshActivity();
    } catch {
      setReadError('Could not mark all as read. Check your connection and try again.');
    } finally {
      allPending.current = false;
      setReadingAll(false);
    }
  }
  async function clear(id: string | null, throughId = 0) {
    if (clearInProgress.current) return;
    clearInProgress.current = true;
    setClearing(true);
    try {
      if (id !== null) {
        await clearNotification(id);
        clearedIds.current.add(id);
      } else {
        await clearAllNotifications(throughId);
        clearedThrough.current = Math.max(clearedThrough.current, throughId);
        setCursor(undefined);
      }
      setItems((previous) => previous.filter(isVisible));
      await refreshActivity();
    } finally {
      clearInProgress.current = false;
      setClearing(false);
    }
  }
  return {
    items,
    unreadCount,
    loading,
    refreshing,
    error,
    readError,
    readingAll,
    loadingMore,
    hasMore: !!cursor,
    reload: () => (failedPage ? load('more', failedPage) : load('refresh')),
    refresh: () => load('refresh'),
    loadMore: () => load('more', cursor),
    markRead,
    markAllRead,
    clearing,
    clearOne: (id: string) => clear(id),
    clearAll: (throughId: number) => clear(null, throughId),
  };
}
export type NotificationsState = ReturnType<typeof useNotifications>;

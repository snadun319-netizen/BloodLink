import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useForegroundRefresh } from '../hooks/useForegroundRefresh';
import { fetchRequestsData } from '../requests/services/requestsService';
import { RequestsData } from '../requests/types/requests';

interface Activity {
  data: RequestsData | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}
const Context = createContext<Activity>({ data: null, loading: false, error: null, refresh: async () => {} });

export function DonorActivityProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const accountId = isAuthenticated ? String(user?.id || '') : '';
  const currentAccount = useRef(accountId);
  currentAccount.current = accountId;
  const [data, setData] = useState<RequestsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    if (!accountId) return;
    try {
      const result = await fetchRequestsData();
      if (currentAccount.current === accountId) { setData(result); setError(null); }
    } catch (err) {
      if (currentAccount.current === accountId) setError(err instanceof Error ? err.message : 'We could not load blood requests. Please try again.');
    } finally {
      if (currentAccount.current === accountId) setLoading(false);
    }
  }, [accountId]);
  useEffect(() => {
    setData(null); setError(null); setLoading(!!accountId);
    void refresh();
  }, [refresh, accountId]);
  useForegroundRefresh(refresh);
  return <Context.Provider value={{ data, loading, error, refresh }}>{children}</Context.Provider>;
}

export const useDonorActivity = () => useContext(Context);

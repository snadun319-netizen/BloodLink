import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

// Keep an open screen current without polling while the app is in the background.
export function useForegroundRefresh(refresh: () => Promise<unknown>, intervalMs = 30000) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    let running = false;
    const update = async () => {
      if (running || (AppState.currentState && AppState.currentState !== 'active')) return;
      running = true;
      try { await latest.current(); } catch { /* The owning screen displays errors. */ }
      finally { running = false; }
    };
    const timer = setInterval(update, intervalMs);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void update(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [intervalMs]);
}

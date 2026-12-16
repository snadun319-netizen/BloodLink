import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { currentPosition } from '../requests/hooks/useDirections';

const Context = createContext({ consented: false, busy: false, message: '', update: async (_enabled: boolean) => {} });
export function CurrentLocationProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const account = isAuthenticated ? String(user?.id || '') : '';
  const owner = useRef(account); owner.current = account;
  const [consented, setConsented] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const flight = useRef(false);
  const lastAttempt = useRef(0);
  const refresh = useCallback(async (enabled: boolean) => {
    if (!account || flight.current) return;
    flight.current = true; setBusy(true);
    lastAttempt.current = Date.now();
    try {
      let payload: object = { consented: enabled };
      let fix = false;
      if (enabled) {
        try {
          const { coords, timestamp } = await currentPosition();
          if (!Number.isFinite(coords.latitude) || Math.abs(coords.latitude)>90 || !Number.isFinite(coords.longitude)
            || Math.abs(coords.longitude)>180 || coords.accuracy==null || coords.accuracy<0 || coords.accuracy>100
            || !Number.isFinite(coords.accuracy) || !Number.isFinite(timestamp) || Math.abs(Date.now()-timestamp)>30000) throw new Error();
          payload = { consented: true, latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, observedAt: new Date(timestamp).toISOString() };
          fix = true;
        } catch { /* Clear a previous fix so home fallback applies immediately when online. */ }
      }
      if (owner.current !== account || AppState.currentState !== 'active') return;
      await api.authPatch('/donors/me/current-location', payload);
      if (owner.current === account) {
        setConsented(enabled);
        setMessage(fix ? 'Current position shared for nearby matching.' : enabled ? 'Current position unavailable. Your confirmed home pin is used.' : 'Current position sharing is off. Your confirmed home pin is used.');
      }
    } catch {
      if (owner.current === account) setMessage('Could not save location settings. Retry when connected; any previously shared fix expires automatically.');
    } finally { flight.current = false; if (owner.current === account) setBusy(false); }
  }, [account]);
  useEffect(() => {
    setConsented(false); setBusy(false); setMessage('');
    if (account) api.authGet<{consented:boolean}>('/donors/me/current-location').then(value => {
      if (owner.current === account) setConsented(value.data?.consented === true);
    }).catch(() => { if (owner.current===account) setMessage('Could not load location preferences. Retry when connected.'); });
  }, [account]);
  useEffect(() => {
    if (!consented) return;
    const update = () => { if (AppState.currentState === 'active' && Date.now()-lastAttempt.current>=60000) void refresh(true); };
    update();
    const timer = setInterval(update, 300000);
    const listener = AppState.addEventListener('change', state => { if (state==='active') update(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [consented, refresh]);
  return <Context.Provider value={{ consented, busy, message, update: refresh }}>{children}</Context.Provider>;
}
export function CurrentLocationPreference() {
  const state = useContext(Context);
  return <View style={{ padding: 16, gap: 8 }}>
    <Text style={{ fontWeight: '700' }}>Current location for nearby requests</Text>
    <Text>Choose to share a precise foreground position for matching. It takes priority for up to 10 minutes; otherwise your confirmed home pin is used. No background tracking. Directions permission is separate.</Text>
    <Pressable accessibilityRole="button" disabled={state.busy} onPress={() => void state.update(!state.consented)}>
      <Text>{state.busy ? 'Updating…' : state.consented ? 'Stop sharing current position' : 'Allow current position for matching'}</Text>
    </Pressable>
    {state.message ? <Text accessibilityRole="alert">{state.message}</Text> : null}
  </View>;
}

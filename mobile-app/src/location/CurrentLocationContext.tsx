import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { currentPosition } from '../requests/hooks/useDirections';
import { typography, uiColors } from '../theme/tokens';

const Context = createContext({ consented: false, busy: false, message: '', update: async (_enabled: boolean) => { } });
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
          if (!Number.isFinite(coords.latitude) || Math.abs(coords.latitude) > 90 || !Number.isFinite(coords.longitude)
            || Math.abs(coords.longitude) > 180 || coords.accuracy == null || coords.accuracy < 0 || coords.accuracy > 100
            || !Number.isFinite(coords.accuracy) || !Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > 30000) throw new Error();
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
    if (account) api.authGet<{ consented: boolean }>('/donors/me/current-location').then(value => {
      if (owner.current === account) setConsented(value.data?.consented === true);
    }).catch(() => { if (owner.current === account) setMessage('Could not load location preferences. Retry when connected.'); });
  }, [account]);
  useEffect(() => {
    if (!consented) return;
    const update = () => { if (AppState.currentState === 'active' && Date.now() - lastAttempt.current >= 60000) void refresh(true); };
    update();
    const timer = setInterval(update, 300000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') update(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [consented, refresh]);
  return <Context.Provider value={{ consented, busy, message, update: refresh }}>{children}</Context.Provider>;
}
export function CurrentLocationPreference() {
  const state = useContext(Context);
  const isError = state.message.startsWith('Could not');

  return (
    <View style={styles.section}>
      <View style={styles.row}>
        <View style={styles.textCol}>
          <Text style={styles.title}>Live location matching</Text>
          <Text style={styles.status}>
            {state.consented ? 'Sharing current location' : 'Using saved home pin'}
          </Text>
          <Text style={styles.subtitle}>
            Find closer urgent requests while the app is open.
          </Text>
        </View>
        {state.busy && (
          <ActivityIndicator
            size="small"
            color={uiColors.crimson}
            accessibilityLabel="Updating location preference"
          />
        )}
        <Switch
          value={state.consented}
          onValueChange={(next) => void state.update(next)}
          disabled={state.busy}
          {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : {})}
          trackColor={{ false: '#C9CED3', true: uiColors.crimson }}
          thumbColor="#FFFFFF"
          accessibilityLabel="Share current location for nearby requests"
          accessibilityState={{ disabled: state.busy, busy: state.busy }}
        />
      </View>

      {!!state.message && (
        <View style={[styles.messageBox, isError && styles.messageError]}>
          <Ionicons
            name={isError ? 'alert-circle-outline' : 'information-circle-outline'}
            size={16}
            color={isError ? uiColors.error : uiColors.info}
          />
          <Text
            accessibilityRole="alert"
            style={[styles.messageText, isError && styles.messageTextError]}
          >
            {state.message}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: uiColors.divider,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.sectionHeading,
    color: uiColors.text,
  },
  status: {
    ...typography.label,
    color: uiColors.crimson,
  },
  subtitle: {
    ...typography.supporting,
    color: uiColors.textSecondary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: uiColors.background,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipText: {
    ...typography.timestamp,
    color: uiColors.textSecondary,
    fontWeight: '500',
  },
  messageBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: uiColors.infoSoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  messageError: {
    backgroundColor: uiColors.errorSoft,
  },
  messageText: {
    ...typography.caption,
    color: uiColors.info,
    flex: 1,
  },
  messageTextError: {
    color: uiColors.error,
  },
});

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { currentPosition } from '../requests/hooks/useDirections';
import { useLanguage } from '../i18n';
import { typography, uiColors } from '../theme/tokens';

type LocationStatusKey =
  | ''
  | 'liveLocation.msgShared'
  | 'liveLocation.msgUnavailableFallback'
  | 'liveLocation.msgOffFallback'
  | 'liveLocation.msgSaveError'
  | 'liveLocation.msgLoadError';

const Context = createContext<{
  consented: boolean;
  busy: boolean;
  messageKey: LocationStatusKey;
  update: (enabled: boolean) => Promise<void>;
}>({ consented: false, busy: false, messageKey: '', update: async () => {} });

export function CurrentLocationProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const account = isAuthenticated ? String(user?.id || '') : '';
  const owner = useRef(account); owner.current = account;
  const [consented, setConsented] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messageKey, setMessageKey] = useState<LocationStatusKey>('');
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
        setMessageKey(fix ? 'liveLocation.msgShared' : enabled ? 'liveLocation.msgUnavailableFallback' : 'liveLocation.msgOffFallback');
      }
    } catch {
      if (owner.current === account) setMessageKey('liveLocation.msgSaveError');
    } finally { flight.current = false; if (owner.current === account) setBusy(false); }
  }, [account]);
  useEffect(() => {
    setConsented(false); setBusy(false); setMessageKey('');
    if (account) api.authGet<{ consented: boolean }>('/donors/me/current-location').then(value => {
      if (owner.current === account) setConsented(value.data?.consented === true);
    }).catch(() => { if (owner.current === account) setMessageKey('liveLocation.msgLoadError'); });
  }, [account]);
  useEffect(() => {
    if (!consented) return;
    const update = () => { if (AppState.currentState === 'active' && Date.now() - lastAttempt.current >= 60000) void refresh(true); };
    update();
    const timer = setInterval(update, 300000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') update(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [consented, refresh]);
  return <Context.Provider value={{ consented, busy, messageKey, update: refresh }}>{children}</Context.Provider>;
}
export function CurrentLocationPreference() {
  const state = useContext(Context);
  const { t } = useLanguage();
  const isError = state.messageKey === 'liveLocation.msgSaveError' || state.messageKey === 'liveLocation.msgLoadError';

  return (
    <View style={styles.section}>
      <View style={styles.row}>
        <View style={styles.textCol}>
          <Text style={styles.title}>{t('liveLocation.title')}</Text>
          <Text style={styles.status}>
            {state.consented ? t('liveLocation.sharing') : t('liveLocation.usingHome')}
          </Text>
          <Text style={styles.subtitle}>
            {t('liveLocation.subtitle')}
          </Text>
        </View>
        {state.busy && (
          <ActivityIndicator
            size="small"
            color={uiColors.crimson}
            accessibilityLabel={t('liveLocation.updatingA11y')}
          />
        )}
        <Switch
          value={state.consented}
          onValueChange={(next) => void state.update(next)}
          disabled={state.busy}
          {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : {})}
          trackColor={{ false: '#C9CED3', true: uiColors.crimson }}
          thumbColor="#FFFFFF"
          accessibilityLabel={t('liveLocation.switchA11y')}
          accessibilityState={{ disabled: state.busy, busy: state.busy }}
        />
      </View>

      {!!state.messageKey && (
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
            {t(state.messageKey)}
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

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import DonorBottomNav, { DonorTab } from '../../components/DonorBottomNav';
import { AppButton, AppConfirmationDialog } from '../../components/ui';
import { useLanguage } from '../../i18n';
import { dimensions, radii, typography as t, uiColors as c } from '../../theme/tokens';
import { AlertRequestItem } from '../types/requests';
import { useDirections } from '../hooks/useDirections';
import { validPin } from '../utils/directions';
import { requestProgress, unavailableReason } from '../utils/requestProgress';

interface Props {
  request: AlertRequestItem | null;
  onClose: () => void;
  onRespond: (request: AlertRequestItem, status: 'accepted' | 'declined') => void;
  error: string | null;
  responding: 'accepted' | 'declined' | null;
  feedError: string | null;
  refreshing: boolean;
  onRefresh: () => void;
  onNavigate: (tab: DonorTab) => void;
}

function Fact({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={s.fact}>
      <Ionicons name={icon} size={17} color={c.crimson} />
      <Text style={s.label}>{label}</Text>
      <Text style={s.value}>{value}</Text>
    </View>
  );
}

export function RequestDetailModal({
  request: r,
  onClose,
  onRespond,
  error,
  responding,
  feedError,
  refreshing,
  onRefresh,
  onNavigate,
}: Props) {
  const { language, t, td } = useLanguage();
  const [confirm, setConfirm] = useState(false);
  const { locating, directionsError, handleOpenDirections } = useDirections(r?.location);
  const [, tick] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => listener.remove();
  }, [onClose]);
  const deadline = Date.parse(r?.expiresAt ?? '');
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    const remaining = deadline - Date.now();
    if (remaining <= 0 || remaining > 2147483647) return;
    const timer = setTimeout(() => tick((n) => n + 1), remaining + 1);
    return () => clearTimeout(timer);
  }, [deadline]);
  const reason = r
    ? unavailableReason(r, language)
    : t('requestDetail.noLongerAvailable');
  const group = r?.bloodGroup.split(' ')[0];
  const progress = r && requestProgress(r.unitsNeeded, r.collectedUnits);
  const validTotal = r && Number.isSafeInteger(r.unitsNeeded) && r.unitsNeeded > 0;
  const priority = r?.priority ?? (r?.isUrgent || r?.type === 'urgent' ? 'Urgent' : null);
  const urgent = priority === 'Emergency' || priority === 'Urgent';
  const busy = !!responding || refreshing;
  const blocked = !!feedError || !!reason || busy;
  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <SafeAreaView edges={['top', 'left', 'right']} style={s.top}>
        <View style={[s.width, s.toolbar]}>
          <Pressable
            accessibilityLabel={t('requestDetail.backToRequestsA11y')}
            accessibilityRole="button"
            disabled={!!responding}
            onPress={onClose}
            style={({ pressed }) => [s.back, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="chevron-back" size={23} color={c.surface} />
          </Pressable>
          <View style={s.badge}>
            <Ionicons name={urgent ? 'pulse' : 'water-outline'} size={17} color={c.surface} />
            <Text style={s.badgeText}>{urgent && priority ? t('requestDetail.priorityRequest', { priority: td(priority) }) : t('requestDetail.bloodRequest')}</Text>
          </View>
          <View style={{ width: 44 }} />
        </View>
      </SafeAreaView>
      <SafeAreaView edges={['left', 'right']} style={s.root}>
        <ScrollView
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.crimson} />
          }
          showsVerticalScrollIndicator={false}
        >
          {r && (
            <View style={s.hero}>
              <Ionicons name="water" size={118} color="#ffffff0d" style={s.water} />
              <View style={[s.width, s.summary]}>
                <View style={s.tile}>
                  <Text style={s.group}>{group}</Text>
                </View>
                <View style={s.flex}>
                  {!reason && !feedError && <Text style={s.match}>{t('requestDetail.bloodGroupMatches')}</Text>}
                  <Text accessibilityRole="header" style={s.title}>
                    {reason || feedError
                      ? t('requestDetail.titleDetails')
                      : urgent
                        ? t('requestDetail.titleUrgent')
                        : t('requestDetail.titleStandard')}
                  </Text>
                  <Text style={s.meta}>
                    #BL-{r.id} · {td(r.timeAgo)}
                  </Text>
                </View>
              </View>
            </View>
          )}
          <View style={[s.width, s.body]}>
            {feedError && (
              <View style={s.card}>
                <Text accessibilityRole="alert" style={s.error}>
                  {td(feedError)}
                </Text>
                <AppButton
                  label={t('common.tryAgain')}
                  variant="outlined"
                  loading={refreshing}
                  onPress={onRefresh}
                />
              </View>
            )}
            {!r && refreshing ? (
              <ActivityIndicator color={c.crimson} />
            ) : (
              reason && (
                <View style={s.card}>
                  <Text accessibilityRole="alert" style={s.heading}>
                    {reason}
                  </Text>
                  <AppButton label={t('requestDetail.viewRequestsBtn')} onPress={onClose} />
                </View>
              )
            )}
            {r && (
              <>
                <View style={s.card}>
                  <View style={s.row}>
                    <View style={s.hospital}>
                      <Ionicons name="business-outline" color={c.crimson} size={24} />
                    </View>
                    <View style={s.flex}>
                      <Text style={s.heading}>{r.hospitalName}</Text>
                      {!!r.department && <Text style={s.note}>{r.department}</Text>}
                      {r.verifiedInstitution && (
                        <View style={s.verified}>
                          <Ionicons name="shield-checkmark" size={14} color={c.success} />
                          <Text style={s.verifiedText}>{t('requestDetail.verifiedInstitution')}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <View style={[s.row, s.divider]}>
                    <View style={s.flex}>
                      <Text style={s.address}>{r.address ? td(r.address) : t('requestDetail.addressUnavailable')}</Text>
                      <Text style={s.note}>{r.distance ? td(r.distance) : t('requestDetail.distanceUnavailable')}</Text>
                      {!!r.contactNumber && (
                        <Text selectable style={s.note}>
                          {r.contactNumber}
                        </Text>
                      )}
                    </View>
                    {validPin(r.location) && (
                      <AppButton
                        label={t('requestDetail.openMaps')}
                        variant="secondary"
                        style={s.map}
                        icon={(color) => (
                          <Ionicons name="navigate-outline" size={16} color={color} />
                        )}
                        loading={locating}
                        onPress={handleOpenDirections}
                      />
                    )}
                  </View>
                  {directionsError && (
                    <Text accessibilityRole="alert" style={s.error}>
                      {directionsError}
                    </Text>
                  )}
                </View>
                <View style={s.card}>
                  <Text style={s.heading}>{t('requestDetail.clinicalRequirements')}</Text>
                  <Fact
                    icon="water"
                    label={
                      r.bloodGroups && r.bloodGroups.length > 1 ? t('requestDetail.bloodGroups') : t('requestDetail.bloodGroup')
                    }
                    value={r.bloodGroups?.join(', ') || td(r.bloodGroup)}
                  />
                  <View style={s.divider}>
                    <Fact
                      icon="medkit-outline"
                      label={t('requestDetail.unitsNeeded')}
                      value={validTotal ? String(r.unitsNeeded) : t('common.unavailable')}
                    />
                    {progress ? (
                      <>
                        <View
                          style={s.track}
                          accessibilityRole="progressbar"
                          accessibilityLabel={t('requestDetail.unitsCollectedA11y')}
                          accessibilityValue={{
                            min: 0,
                            max: r.unitsNeeded,
                            now: Math.min(r.unitsNeeded, progress.collected),
                          }}
                        >
                          <View
                            style={[s.fill, { width: (progress.percent + '%') as `${number}%` }]}
                          />
                        </View>
                        <View style={s.stats}>
                          <Text style={s.note}>{t('requestDetail.collectedCount', { count: progress.collected })}</Text>
                          <Text style={s.remaining}>{t('requestDetail.remainingCount', { count: progress.remaining })}</Text>
                        </View>
                      </>
                    ) : (
                      <Text style={s.note}>{t('requestDetail.progressUnavailable')}</Text>
                    )}
                  </View>
                  {Number.isFinite(deadline) && (
                    <View style={s.divider}>
                      <Fact
                        icon="time-outline"
                        label={t('requestDetail.respondBy')}
                        value={new Intl.DateTimeFormat('en-GB', {
                          timeZone: 'Asia/Colombo',
                          day: 'numeric',
                          month: 'short',
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        }).format(deadline)}
                      />
                    </View>
                  )}
                  {priority && (
                    <View style={s.divider}>
                      <Fact icon="pulse-outline" label={t('requestDetail.priority')} value={td(priority)} />
                    </View>
                  )}
                  {!!r.patientCase && r.patientCase !== 'Institution blood donation request' && (
                    <Text style={[s.address, s.divider]}>{r.patientCase}</Text>
                  )}
                </View>
                {!reason && (
                  <View style={s.actions}>
                    {r.canAccept === false && (
                      <Text style={s.warning}>
                        {r.acceptanceBlockedReason
                          ? td(r.acceptanceBlockedReason)
                          : t('requestDetail.cannotAcceptFallback')}
                      </Text>
                    )}
                    {!!error && (
                      <Text accessibilityRole="alert" style={s.error}>
                        {td(error)}
                      </Text>
                    )}
                    <AppButton
                      label={
                        r.canAccept === false
                          ? t('requestDetail.acceptanceUnavailable')
                          : t('requestDetail.acceptAndCoordinate')
                      }
                      style={s.primary}
                      icon={(color) => <Ionicons name="checkmark" size={21} color={color} />}
                      disabled={blocked || r.canAccept === false}
                      loading={responding === 'accepted'}
                      onPress={() => onRespond(r, 'accepted')}
                    />
                    <AppButton
                      label={t('requestDetail.unableToDonate')}
                      variant="outlined"
                      disabled={blocked}
                      loading={responding === 'declined'}
                      onPress={() => setConfirm(true)}
                    />
                    <Text style={s.reminder}>
                      {t('requestDetail.eligibilityReminder')}
                    </Text>
                  </View>
                )}
                <AppConfirmationDialog
                  visible={confirm && !blocked}
                  title={t('requestDetail.declineTitle')}
                  message={t('requestDetail.declineMessage')}
                  confirmLabel={t('requestDetail.declineConfirm')}
                  onCancel={() => setConfirm(false)}
                  onConfirm={() => {
                    setConfirm(false);
                    onRespond(r, 'declined');
                  }}
                />
              </>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
      <DonorBottomNav activeTab="Requests" onSelect={onNavigate} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background },
  flex: { flex: 1, minWidth: 0 },
  width: { alignSelf: 'center', maxWidth: dimensions.content, width: '100%' },
  top: { backgroundColor: c.crimson, marginBottom: -1, paddingBottom: 1, zIndex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff20',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 24,
    backgroundColor: '#ffffff1f',
    flexShrink: 1,
  },
  badgeText: { ...t.inputLabel, color: c.surface, flexShrink: 1 },
  hero: {
    backgroundColor: c.crimson,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    overflow: 'hidden',
  },
  water: { position: 'absolute', right: -6, bottom: -22 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 18,
    gap: 16,
  },
  tile: {
    minWidth: 74,
    minHeight: 74,
    paddingHorizontal: 6,
    borderRadius: 18,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  group: { ...t.display, color: c.crimson },
  match: { ...t.supporting, color: c.soft },
  title: { ...t.pageTitle, color: c.surface, marginVertical: 2 },
  meta: { ...t.caption, color: c.soft },
  body: { paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  card: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 10,
    backgroundColor: c.surface,
    borderRadius: radii.panel,
    borderColor: c.divider,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hospital: {
    backgroundColor: c.soft,
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { ...t.sectionHeading, color: c.text },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  verifiedText: { ...t.supporting, color: c.success, flexShrink: 1 },
  address: { ...t.description, color: c.text },
  note: { ...t.caption, color: c.textSecondary },
  map: { paddingHorizontal: 10, paddingVertical: 8, minHeight: 44, maxWidth: '48%' },
  divider: { borderTopWidth: 1, borderColor: c.divider, paddingTop: 9 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  label: { ...t.description, color: c.text, flex: 1 },
  value: { ...t.label, color: c.text, maxWidth: '58%', textAlign: 'right' },
  track: {
    height: 7,
    backgroundColor: c.divider,
    borderRadius: 8,
    overflow: 'hidden',
    marginTop: 9,
    marginBottom: 6,
  },
  fill: { height: '100%', backgroundColor: c.crimson, borderRadius: 8 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  remaining: { ...t.inputLabel, color: c.crimson },
  actions: { gap: 10 },
  primary: { minHeight: 52 },
  reminder: { ...t.caption, color: c.textSecondary, textAlign: 'center', paddingHorizontal: 8 },
  warning: {
    ...t.description,
    color: c.warning,
    backgroundColor: c.warningSoft,
    padding: 12,
    borderRadius: 12,
  },
  error: { ...t.description, color: c.error },
});

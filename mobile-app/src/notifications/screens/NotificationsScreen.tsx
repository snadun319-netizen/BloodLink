import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useDonorActivity } from '../../context/DonorActivityContext';
import DonorBottomNav, { DonorTab } from '../../components/DonorBottomNav';
import { AppButton, AppConfirmationDialog } from '../../components/ui';
import { dimensions, typography as typo, uiColors as c } from '../../theme/tokens';
import { FilterChips, GuidelinesModal, LabReportModal, NotificationCard } from '../components';
import { CampDetailModal } from '../components/CampDetailModal';
import { HealthAlertDetailModal } from '../components/HealthAlertDetailModal';
import { NotificationsState } from '../hooks/useNotifications';
import {
  BloodCampDetails,
  fetchCampDetails,
  fetchPrivateHealthMessage,
  PrivateHealthMessage,
} from '../services/notificationsService';
import { AppNotification } from '../types/notifications';
import { FILTERS } from '../utils/kindConfig';
import { inboxTime } from '../utils/timeAgo';
import { useLanguage } from '../../i18n';

interface Props {
  state: NotificationsState;
  onBack?: () => void;
  onViewRequest: (id: string, active: boolean) => void;
  onNavigateTab: (tab: DonorTab) => void;
}

function category(n: AppNotification) {
  if (n.hasPrivateMessage || n.kind === 'health_advisory' || n.kind === 'lab_result')
    return 'doctor';
  return n.requestId ? 'urgent' : n.category;
}

export default function NotificationsScreen({
  state,
  onBack,
  onViewRequest,
  onNavigateTab,
}: Props) {
  const { items, unreadCount, loading, error, refreshing } = state;
  const { user } = useAuth();
  const { language, t, td } = useLanguage();
  const activity = useDonorActivity();
  const [filter, setFilter] = useState('all');
  const [guidelines, setGuidelines] = useState(false);
  const [lab, setLab] = useState<AppNotification | null>(null);
  const [message, setMessage] = useState<PrivateHealthMessage | null>(null);
  const [opened, setOpened] = useState<AppNotification | null>(null);
  const [privateError, setPrivateError] = useState('');
  const [campModal, setCampModal] = useState<{
    notificationId: string;
    camp: BloodCampDetails | null;
    loading: boolean;
    error: string;
  } | null>(null);
  const pending = useRef<symbol | null>(null);
  const [clearTarget, setClearTarget] = useState<{ id: string } | { throughId: number } | null>(
    null,
  );
  const [clearError, setClearError] = useState('');
  const single = clearTarget && 'id' in clearTarget;
  async function confirmClear() {
    if (!clearTarget || state.clearing) return;
    setClearError('');
    try {
      if ('id' in clearTarget) await state.clearOne(clearTarget.id);
      else await state.clearAll(clearTarget.throughId);
      setClearTarget(null);
    } catch (e) {
      setClearError(e instanceof Error ? td(e.message) : t('notifications.errorClear'));
    }
  }
  async function openCamp(notificationId: string) {
    setCampModal({ notificationId, camp: null, loading: true, error: '' });
    try {
      const camp = await fetchCampDetails(notificationId);
      setCampModal({ notificationId, camp, loading: false, error: '' });
      void state.markRead(notificationId);
    } catch (e) {
      setCampModal({
        notificationId,
        camp: null,
        loading: false,
        error: e instanceof Error ? td(e.message) : t('notifications.errorLoadCamp'),
      });
    }
  }
  async function open(n: AppNotification) {
    if (n.kind === 'blood_camp' || n.kind === 'blood_camp_cancelled') {
      await openCamp(n.id);
      return;
    }
    if (n.hasPrivateMessage) {
      if (pending.current) return;
      const token = Symbol();
      pending.current = token;
      setOpened(n);
      setMessage(null);
      setPrivateError('');
      try {
        const result = await fetchPrivateHealthMessage(n.id);
        if (pending.current !== token) return;
        setMessage(result);
        void state.markRead(n.id);
      } catch (e) {
        if (pending.current === token)
          setPrivateError(
            e instanceof Error ? td(e.message) : t('notifications.errorOpenPrivate'),
          );
      } finally {
        if (pending.current === token) pending.current = null;
      }
      return;
    }
    void state.markRead(n.id);
    if (n.kind === 'lab_result') {
      if (n.labReport) setLab(n);
      return;
    }
    if (n.requestId) onViewRequest(n.requestId, activity.data?.activeMission?.id === n.requestId);
    else if (n.kind === 'profile_synced') onNavigateTab('Profile');
    else if (n.kind === 'community_impact' && n.title === 'Donation recorded')
      onNavigateTab('History');
    else if (n.honor)
      await Share.share({ message: n.honor.title + ' - verified by ' + n.honor.verifiedBy }).catch(
        () => {},
      );
    else if (n.kind === 'health_advisory' && n.eligibleInDays != null) setGuidelines(true);
  }

  const filterLabels: Record<string, string> = {
    all: t('notifications.filterAll'),
    urgent: t('notifications.filterRequests'),
    doctor: t('notifications.filterHealth'),
    system: t('notifications.filterUpdates'),
  };
  const localizedFilters = FILTERS.map((f) => ({ ...f, label: filterLabels[f.key] ?? f.label }));
  const compact = useWindowDimensions().width < 365;
  const now = new Date();
  const requests = new Map(activity.data?.alerts.map((r) => [r.id, r]));
  const groups = new Map<string, { item: AppNotification; time: string }[]>();
  for (const item of items) {
    if (filter !== 'all' && category(item) !== filter) continue;
    const { section, label } = inboxTime(item.createdAt, now, language);
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section)!.push({ item, time: label });
  }
  const empty = items.length === 0;
  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right']}>
      <View style={s.header}>
        <View style={[s.width, s.top]}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={t('common.goBack')}
            style={({ pressed }) => [s.back, pressed && s.pressed]}
          >
            <Ionicons name="arrow-back" size={22} color={c.text} />
          </Pressable>
          <View style={s.heading}>
            <Text style={[s.title, compact && typo.section]} accessibilityRole="header">
              {t('notifications.title')}
            </Text>
            {!!unreadCount && (
              <Text style={s.count} accessibilityLiveRegion="polite">
                {t('notifications.unreadCount', { count: unreadCount })}
              </Text>
            )}
          </View>
          {(unreadCount > 0 || state.readingAll) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('notifications.markAllReadA11y')}
              disabled={state.readingAll || state.clearing}
              onPress={state.markAllRead}
              style={({ pressed }) => [s.read, pressed && s.pressed]}
            >
              {state.readingAll ? (
                <ActivityIndicator color={c.crimson} />
              ) : (
                !compact && <Ionicons name="checkmark-done" size={18} color={c.crimson} />
              )}
              <Text style={s.link}>{t('notifications.markAllRead')}</Text>
            </Pressable>
          )}
        </View>
        {!empty && <FilterChips filters={localizedFilters} selected={filter} onSelect={setFilter} />}
      </View>
      <ScrollView
        contentContainerStyle={[s.width, s.content]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={state.refresh} tintColor={c.crimson} />
        }
      >
        {!!state.readError && (
          <Text accessibilityRole="alert" style={s.error}>
            {td(state.readError)}
          </Text>
        )}
        {empty && (loading || refreshing) ? (
          <View style={s.center}>
            <ActivityIndicator size="large" color={c.crimson} />
            <Text style={s.muted}>{t('notifications.loading')}</Text>
          </View>
        ) : (
          <>
            {!!error && (
              <View style={empty ? s.center : s.banner}>
                <Ionicons name="cloud-offline-outline" size={28} color={c.crimson} />
                <Text accessibilityRole="alert" style={s.muted}>
                  {td(error)}
                </Text>
                <AppButton
                  label={t('common.tryAgain')}
                  onPress={state.reload}
                  loading={refreshing}
                  variant="outlined"
                />
              </View>
            )}
            {!groups.size && !error && (
              <View style={s.center}>
                <View style={s.bell}>
                  <Ionicons name="notifications-outline" color={c.crimson} size={32} />
                </View>
                <Text style={s.empty}>{t('notifications.emptyTitle')}</Text>
                <Text style={s.muted}>
                  {filter === 'all'
                    ? t('notifications.emptyAll')
                    : t('notifications.emptyCategory')}
                </Text>
                {filter !== 'all' && (
                  <AppButton
                    label={t('notifications.viewAllBtn')}
                    variant="text"
                    onPress={() => setFilter('all')}
                  />
                )}
              </View>
            )}
            {[...groups.entries()].map(([section, rows], index) => (
              <View key={section} style={s.section}>
                <View style={s.sectionRow}>
                  <Text accessibilityRole="header" style={s.sectionTitle}>
                    {section}
                  </Text>
                  {index === 0 && filter === 'all' && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('notifications.clearAllA11y')}
                      disabled={state.clearing || state.readingAll}
                      style={s.clear}
                      onPress={() => {
                        setClearError('');
                        setClearTarget({ throughId: Math.max(...items.map((n) => Number(n.id))) });
                      }}
                    >
                      <Ionicons name="trash-outline" size={15} color={c.textSecondary} />
                      <Text style={s.clearText}>{t('notifications.clearAll')}</Text>
                    </Pressable>
                  )}
                </View>
                {rows.map(({ item, time }) => (
                  <NotificationCard
                    key={item.id}
                    time={time}
                    notification={item}
                    request={item.requestId ? requests.get(item.requestId) : undefined}
                    active={!!item.requestId && activity.data?.activeMission?.id === item.requestId}
                    feedReady={!!activity.data && !activity.error}
                    onPress={() => open(item)}
                    clearing={state.clearing}
                    onClear={() => {
                      setClearError('');
                      setClearTarget({ id: item.id });
                    }}
                  />
                ))}
              </View>
            ))}
            {state.hasMore && (
              <AppButton
                label={t('notifications.loadEarlier')}
                variant="outlined"
                onPress={state.loadMore}
                loading={state.loadingMore}
                disabled={refreshing || state.readingAll}
              />
            )}
          </>
        )}
      </ScrollView>
      <DonorBottomNav activeTab={null} onSelect={onNavigateTab} />
      <AppConfirmationDialog
        visible={!!clearTarget}
        title={single ? t('notifications.clearOneTitle') : t('notifications.clearAllTitle')}
        message={single ? t('notifications.clearOneMessage') : t('notifications.clearAllMessage')}
        confirmLabel={t('notifications.clearConfirmBtn')}
        onConfirm={confirmClear}
        onCancel={() => setClearTarget(null)}
        loading={state.clearing}
        error={clearError}
      />
      {opened && (
        <HealthAlertDetailModal
          key={opened.id}
          visible
          alert={message}
          loading={!message && !privateError}
          error={privateError}
          onRetry={() => open(opened)}
          onClose={() => {
            pending.current = null;
            setOpened(null);
            setMessage(null);
          }}
          onAcknowledged={(id, at) =>
            setMessage((prev) =>
              prev?.id === id
                ? { ...prev, acknowledgement_status: 'Acknowledged', acknowledged_at: at }
                : prev,
            )
          }
        />
      )}
      {campModal && (
        <CampDetailModal
          visible
          notificationId={campModal.notificationId}
          camp={campModal.camp}
          loading={campModal.loading}
          error={campModal.error}
          onRetry={() => void openCamp(campModal.notificationId)}
          onClose={() => setCampModal(null)}
        />
      )}
      {guidelines && <GuidelinesModal visible onClose={() => setGuidelines(false)} />}
      {lab && (
        <LabReportModal
          visible
          notification={lab}
          donorName={user?.fullName}
          isMock={false}
          onClose={() => setLab(null)}
        />
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.surface },
  header: { borderBottomWidth: 1, borderColor: c.divider },
  width: { width: '100%', alignSelf: 'center', maxWidth: dimensions.content },
  top: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.background,
  },
  heading: { flexGrow: 1, flexShrink: 1, minWidth: 126 },
  title: { ...typo.pageTitle, color: c.text },
  count: { ...typo.caption, color: c.textSecondary },
  read: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, marginLeft: 'auto' },
  link: { ...typo.inputLabel, color: c.crimson },
  pressed: { opacity: 0.6 },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 24, backgroundColor: c.background },
  section: { gap: 12, marginBottom: 10 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginBottom: -10,
    marginTop: 4,
  },
  sectionTitle: { ...typo.label, color: c.text },
  clear: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
  clearText: { ...typo.caption, color: c.textSecondary },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  bell: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: c.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { ...typo.section, color: c.text, textAlign: 'center' },
  muted: { ...typo.description, color: c.textSecondary, textAlign: 'center' },
  error: { ...typo.description, color: c.error, paddingVertical: 12 },
  banner: { padding: 16, alignItems: 'center', gap: 8 },
});

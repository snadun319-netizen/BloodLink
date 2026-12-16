import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Modal,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import {
  Ionicons,
  Feather,
} from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import DonorBottomNav, { DonorTab } from '../components/DonorBottomNav';
import { api } from '../services/api';
import { useForegroundRefresh } from '../hooks/useForegroundRefresh';
import { useDonorActivity } from '../context/DonorActivityContext';
import { useLanguage } from '../i18n';
import type { RequestAcceptance, RequestTabType } from '../requests/types/requests';
import { colors } from '../theme/colors';
import { AppBottomSheet } from '../components/ui/AppBottomSheet';
import { typography } from '../theme/tokens';

export interface EmergencyMatchData extends RequestAcceptance {
  requestId?: string;
  hospitalName: string;
  bloodGroup: string;
  distance: string;
  details: string;
  requiredUnits: number;
  status?: 'available' | 'en_route';
}

export interface BloodRequestItem extends RequestAcceptance {
  id: string;
  hospitalName: string;
  bloodGroup: string;
  priority: 'Emergency' | 'Critical' | 'Urgent';
  distance: string;
  status: 'available' | 'en_route';
  requiredUnits?: number;
}

export interface DonorProfileData {
  name: string;
  initials: string;
  isVerified: boolean;
  bloodGroup: string;
  rhGroup: string;
  authorityVerified: boolean;
  lastDonationDate: string;
  nextEligibleStatus: string;
  qualificationInterval: string;
  totalDonations: number;
  urgentRequestsCount: number;
  matchedRequestsCount: number;
  unreadNotificationsCount?: number;
  isEligible?: boolean;
}

interface HomeScreenProps {
  initialTab?: DonorTab;
  onNavigateToRequests?: (tab?: RequestTabType) => void;
  onNavigateToBanks?: () => void;
  onNavigateToHistory?: () => void;
  onNavigateToProfile?: () => void;
  onLogout?: () => void;
  onOpenNotifications?: () => void;
}

type TabKey = DonorTab;

function HomeMetricCard({ title, value, detail, share, tone, icon, stacked, accessibilityHint, onPress }: {
  title: string;
  value: number;
  detail: string;
  share?: number;
  tone: 'donations' | 'requests';
  icon: React.ComponentProps<typeof Ionicons>['name'];
  stacked: boolean;
  accessibilityHint?: string;
  onPress?: () => void;
}) {
  const isDonation = tone === 'donations';
  const surface = isDonation ? colors.primary : '#09111E';
  const accent = isDonation ? '#FCE7EA' : '#FBBF24';
  const glowColor = isDonation ? 'rgba(64, 6, 16, 0.24)' : 'rgba(0, 0, 0, 0.35)';
  const footerBg = isDonation ? 'rgba(64, 6, 16, 0.28)' : 'rgba(0, 0, 0, 0.26)';
  const borderColor = isDonation ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.10)';

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={isDonation ? detail : `${value.toLocaleString()} ${title.toLowerCase()}, ${detail}`}
      accessibilityHint={onPress ? accessibilityHint : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        styles.homeMetric,
        { backgroundColor: surface, borderColor, shadowColor: surface },
        stacked && styles.homeMetricStacked,
        pressed && styles.metricPressed,
      ]}
    >
      <View pointerEvents="none" style={styles.metricGlowTopRight} />
      <View pointerEvents="none" style={[styles.metricGlowBottomLeft, { backgroundColor: glowColor }]} />

      <View style={styles.metricBody}>
        <View style={styles.metricHeaderRow}>
          <Text style={styles.metricTitle} numberOfLines={2}>{title}</Text>
          {onPress && (
            <View style={styles.metricShortcut}>
              <Feather name="arrow-up-right" size={14} color="#FFFFFF" />
            </View>
          )}
        </View>

        <View style={styles.metricReadout}>
          <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {value.toLocaleString()}
          </Text>
          <View style={styles.metricEmblem} aria-hidden>
            <Ionicons name={icon} size={22} color={accent} />
          </View>
        </View>
      </View>

      <View style={[styles.metricStrip, { backgroundColor: footerBg, borderTopColor: borderColor }]}>
        <Text style={styles.metricDetail}>{detail}</Text>
        {share !== undefined && (
          <View style={styles.metricTrack} aria-hidden>
            <View style={[styles.metricFill, { backgroundColor: accent, width: `${share * 100}%` }]} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  initialTab = 'Home',
  onNavigateToRequests,
  onNavigateToBanks,
  onNavigateToHistory,
  onNavigateToProfile,
  onOpenNotifications,
}) => {
  const { width, fontScale } = useWindowDimensions();
  const { t, td } = useLanguage();
  const stackMetrics = width / fontScale < 300;
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [showEmergencyCard, setShowEmergencyCard] = useState(true);
  const [selectedRequest, setSelectedRequest] = useState<BloodRequestItem | null>(null);
  const [responseModalVisible, setResponseModalVisible] = useState(false);
  const [emergencyModalVisible, setEmergencyModalVisible] = useState(false);

  // Live real data state from backend
  const [donor, setDonor] = useState<DonorProfileData | null>(null);
  const [emergencyMatch, setEmergencyMatch] = useState<EmergencyMatchData | null>(null);
  const [requestsList, setRequestsList] = useState<BloodRequestItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [responseError, setResponseError] = useState<string | null>(null);
  const [responding, setResponding] = useState(false);
  const { data: activity, refresh: refreshActivity } = useDonorActivity();

  // Fetch real data from backend
  const loadDashboardData = useCallback(async (isRefresh = false, background = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else if (!background) {
      setIsLoading(true);
    }

    try {
      const res = await api.authGet<{
        donor: DonorProfileData;
        emergencyMatch: EmergencyMatchData | null;
        requests: BloodRequestItem[];
      }>('/donors/home');

      if (!res.data?.donor) throw new Error('We could not load your dashboard. Please try again.');

      if (res.ok && res.data) {
        if (res.data.donor) {
          setDonor(res.data.donor);
        }
        setEmergencyMatch(res.data.emergencyMatch || null);
        setRequestsList(res.data.requests || []);
        setLoadError(null);
      }
    } catch (err: any) {
      setLoadError(err?.message ? td(err.message) : t('home.loadError'));
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [t, td]);
  const isEmergencyEnRoute =
    emergencyMatch?.status === 'en_route' ||
    (!!emergencyMatch?.requestId && emergencyMatch.requestId === activity?.activeMission?.id);

  useForegroundRefresh(() => loadDashboardData(false, true));
  useEffect(() => { setShowEmergencyCard(true); }, [emergencyMatch?.requestId]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const currentDonor: DonorProfileData = donor || {
    name: t('home.valuedDonor'),
    initials: 'VD',
    isVerified: false,
    bloodGroup: '—',
    rhGroup: td('Not loaded'),
    authorityVerified: false,
    lastDonationDate: td('None'),
    nextEligibleStatus: td('Not loaded'),
    qualificationInterval: td('Not loaded'),
    totalDonations: 0,
    urgentRequestsCount: 0,
    matchedRequestsCount: 0,
    unreadNotificationsCount: 0,
  };

  const handleRespondToRequest = (item: BloodRequestItem) => {
    setResponseError(null);
    setSelectedRequest(item);
    setResponseModalVisible(true);
  };

  const handleConfirmEnRoute = async (requestId: string) => {
    if (responding) return;
    const request=selectedRequest?.id===requestId?selectedRequest:emergencyMatch?.requestId===requestId?emergencyMatch:null;
    if (request?.canAccept===false) {
      setResponseError(request.acceptanceBlockedReason ? td(request.acceptanceBlockedReason) : t('home.intervalNotPassedError'));
      return;
    }
    setResponding(true); setResponseError(null);
    try {
      await api.authPost(`/donors/requests/${requestId}/respond`, { status: 'en_route' });
      await Promise.all([loadDashboardData(false, true), refreshActivity()]);
    } catch (err) {
      setResponseError(err instanceof Error ? td(err.message) : t('home.responseSaveError'));
      return;
    } finally {
      setResponding(false);
    }

    setRequestsList((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'en_route' } : r))
    );
    if (emergencyMatch && emergencyMatch.requestId === requestId) {
      setEmergencyMatch((prev) => (prev ? { ...prev, status: 'en_route' } : null));
    }
    setResponseModalVisible(false);
    setEmergencyModalVisible(false);
    Alert.alert(
      t('home.enRouteConfirmedTitle'),
      t('home.enRouteConfirmedBody'),
      [{ text: t('common.ok') }]
    );
  };

  const handleTabPress = (tab: TabKey) => {
    setActiveTab(tab);
    if (tab === 'Requests' && onNavigateToRequests) onNavigateToRequests();
    if (tab === 'Banks' && onNavigateToBanks) onNavigateToBanks();
    if (tab === 'History' && onNavigateToHistory) onNavigateToHistory();
    if (tab === 'Profile' && onNavigateToProfile) onNavigateToProfile();
  };

  if (isLoading && !donor && !refreshing) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#961426" />
          <Text style={styles.loadingText}>{t('home.connecting')}</Text>
        </View>
        <DonorBottomNav activeTab={activeTab} onSelect={handleTabPress} />
      </SafeAreaView>
    );
  }

  if (!donor && loadError) {
    return <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.loadingContainer}><Text accessibilityRole="alert" style={{ color: '#961426', padding: 20, textAlign: 'center' }}>{loadError}</Text><TouchableOpacity accessibilityRole="button" onPress={() => loadDashboardData(true)}><Text style={{ color: '#961426', padding: 16 }}>{t('common.tryAgain')}</Text></TouchableOpacity></View>
      <DonorBottomNav activeTab={activeTab} onSelect={handleTabPress} />
    </SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* TOP HEADER */}
      <View style={styles.headerContainer}>
        <View style={styles.headerLeft}>
          <Text style={styles.welcomeSubtext}>{t('home.welcomeBack')}</Text>
          <View style={styles.userNameRow}>
            <Text style={styles.userNameText}>{currentDonor.name}</Text>
            {currentDonor.isVerified && (
              <View style={styles.verifiedBadgeContainer}>
                <Ionicons name="checkmark-circle" size={20} color="#0284C7" />
              </View>
            )}
          </View>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.notificationBellBtn}
            accessibilityRole="button"
            accessibilityLabel={t('home.notificationsA11y', { count: activity?.unreadNotificationsCount ?? currentDonor.unreadNotificationsCount ?? 0 })}
            activeOpacity={0.75}
            onPress={() => {
              if (onOpenNotifications) {
                onOpenNotifications();
              } else {
                Alert.alert(
                  t('home.notificationsAlertTitle'),
                  t('home.notificationsAlertBody', { count: currentDonor.unreadNotificationsCount || 0 }),
                );
              }
            }}
          >
            <Ionicons name="notifications-outline" size={21} color="#334155" />
            {(activity?.unreadNotificationsCount ?? currentDonor.unreadNotificationsCount ?? 0) > 0 && <View style={styles.notificationDot} />}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.userAvatarBtn}
            accessibilityRole="button"
            accessibilityLabel={t('home.openProfileA11y')}
            activeOpacity={0.8}
            onPress={() => handleTabPress('Profile')}
          >
            <Text style={styles.avatarInitialsText}>{currentDonor.initials}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* MAIN SCROLLABLE CONTENT */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDashboardData(true)}
            colors={['#961426']}
            tintColor="#961426"
          />
        }
      >
        {/* 1. EMERGENCY MATCH ALERT CARD */}
        {loadError ? (
          <View style={styles.noticeCard}>
            <Text accessibilityRole="alert" style={styles.noticeErrorText}>{loadError}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.noticeActionBtn}
              onPress={() => loadDashboardData(true)}
            >
              <Text style={styles.noticeActionText}>{t('common.tryAgain')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {!emergencyMatch && activity?.emptyState?.action && activity.emptyState.title !== 'Recorded donation interval has not passed' ? (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeCardTitle}>{td(activity.emptyState.title)}</Text>
            <Text style={styles.noticeCardDesc}>{td(activity.emptyState.message)}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.noticeActionBtn}
              onPress={activity.emptyState.action === 'active' ? () => onNavigateToRequests?.('active') : onNavigateToProfile}
            >
              <Text style={styles.noticeActionText}>
                {activity.emptyState.action === 'active' ? t('home.viewActiveRequest') : t('home.openProfile')}
              </Text>
              <Ionicons name="chevron-forward" size={14} color="#961426" />
            </TouchableOpacity>
          </View>
        ) : null}
        {showEmergencyCard && emergencyMatch != null && (() => {
          const cardContent = (
            <>
              {/* Decorative Background Circles */}
              <View pointerEvents="none" style={styles.bgDecorativeCircleOne} />
              <View pointerEvents="none" style={styles.bgDecorativeCircleTwo} />

              <View style={styles.emergencyCardBody}>
                {/* Top Badges Row */}
                <View style={styles.emergencyTopRow}>
                  <View style={styles.emergencyPillBadge}>
                    <View style={styles.pulsingWhiteDot} />
                    <Text style={styles.emergencyPillText}>{t('home.emergencyMatch')}</Text>
                    <Ionicons name="location-sharp" size={11} color="#FFFFFF" style={styles.pinIcon} />
                    <Text style={styles.emergencyPillText}>{td(emergencyMatch.distance)}</Text>
                  </View>

                  <View style={styles.bloodTypeNeededBadge}>
                    <Text style={styles.bloodTypeNeededText}>{emergencyMatch.bloodGroup}</Text>
                    <Text style={styles.neededLabelText}>{t('home.needed')}</Text>
                  </View>
                </View>

                {/* Hospital Name & Urgent Subtitle */}
                <Text style={styles.emergencyHospitalName}>
                  {emergencyMatch.hospitalName}
                </Text>
                <View style={styles.emergencyDetailsRow}>
                  <View style={styles.amberWarningDot} />
                  <Text style={styles.emergencyDetailsText}>
                    {td(emergencyMatch.details)}
                  </Text>
                </View>
              </View>

              {/* Actions Footer Strip — hidden once the donor has accepted / gone en route */}
              {!isEmergencyEnRoute && (
                <View style={styles.emergencyActionsRow}>
                  <TouchableOpacity
                    style={styles.respondNowButton}
                    accessibilityRole="button"
                    accessibilityLabel={emergencyMatch.canAccept===false?t('home.viewRequest'):t('home.respondNow')}
                    activeOpacity={0.9}
                    onPress={() => onNavigateToRequests ? onNavigateToRequests('alerts') : setEmergencyModalVisible(true)}
                  >
                    <Text style={styles.respondNowButtonText}>
                      {emergencyMatch.canAccept===false ? t('home.viewRequest') : t('home.respondNow')}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color="#961426" style={styles.arrowIcon} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.dismissEmergencyBtn}
                    accessibilityRole="button"
                    accessibilityLabel={t('home.dismissEmergencyA11y')}
                    activeOpacity={0.7}
                    onPress={() => setShowEmergencyCard(false)}
                  >
                    <Ionicons name="close" size={20} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              )}
            </>
          );

          return isEmergencyEnRoute ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.viewActiveAtA11y', { hospital: emergencyMatch.hospitalName })}
              onPress={() => onNavigateToRequests?.('active')}
              style={({ pressed }) => [
                styles.emergencyCard,
                pressed && styles.metricPressed,
              ]}
            >
              {cardContent}
            </Pressable>
          ) : (
            <View style={styles.emergencyCard}>{cardContent}</View>
          );
        })()}

        {/* 2. DONATION ELIGIBILITY (DARK CARD) */}
        <View style={styles.eligibilityCard}>
          <View pointerEvents="none" style={styles.eligibilityGlowTopRight} />
          <View pointerEvents="none" style={styles.eligibilityGlowBottomLeft} />

          <View style={styles.eligibilityCardBody}>
            {/* Top Eligibility Status */}
            <View style={styles.eligibilityTopRow}>
              <View style={styles.eligibilityLabelRow}>
                <Ionicons name="checkmark-circle-outline" size={16} color="#10B981" />
                <Text style={styles.eligibilityLabelText}>{t('home.donationEligibility')}</Text>
              </View>

              <View style={styles.qualifiedBadge}>
                <View style={styles.greenQualifiedDot} />
                <Text style={styles.qualifiedBadgeText}>
                  {td(currentDonor.qualificationInterval)}
                </Text>
              </View>
            </View>

            {/* Check Donation Status Button */}
            <TouchableOpacity
              style={styles.checkStatusButton}
              accessibilityRole="button"
              accessibilityLabel={t('home.checkStatus')}
              accessibilityHint={t('home.checkStatusHint')}
              activeOpacity={0.85}
              onPress={() => handleTabPress('Profile')}
            >
              <Text style={styles.checkStatusButtonText}>{t('home.checkStatus')}</Text>
              <Ionicons name="arrow-forward" size={16} color="#34D399" />
            </TouchableOpacity>

            {/* Donor Blood Group Box */}
            <View style={styles.donorGroupBox}>
              <View style={styles.donorBloodBadgeWrapper}>
                <View style={styles.donorBloodBadge}>
                  <Text style={styles.donorBloodBadgeText}>{currentDonor.bloodGroup}</Text>
                </View>
                {currentDonor.authorityVerified && (
                  <View style={styles.badgeCheckCircle}>
                    <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                  </View>
                )}
              </View>

              <View style={styles.donorGroupInfo}>
                <View style={styles.donorGroupNameRow}>
                  <Text style={styles.donorGroupNameText}>
                    {currentDonor.bloodGroup === 'O-' ? t('home.universalDonorGroup') : t('home.donorBloodGroupLabel')}
                  </Text>
                  <View style={styles.rhPillBadge}>
                    <Text style={styles.rhPillText}>{td(currentDonor.rhGroup)}</Text>
                  </View>
                </View>

                <View style={styles.authorityVerifiedRow}>
                  <Ionicons name="checkmark-circle" size={13} color={currentDonor.authorityVerified ? '#10B981' : '#94A3B8'} />
                  <Text style={styles.authorityVerifiedText}>
                    {currentDonor.authorityVerified ? t('home.verifiedByAuthority') : t('home.pendingAuthorityVerification')}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Date Information Footer Strip */}
          <View style={styles.eligibilityDateRow}>
            <View style={styles.lastDonationBox}>
              <Text style={styles.dateLabelMuted}>{t('home.lastDonation')}</Text>
              <View style={styles.dateValueRow}>
                <View style={styles.grayDot} />
                <Text style={styles.dateValueTextWhite}>
                  {td(currentDonor.lastDonationDate)}
                </Text>
              </View>
            </View>

            <View style={styles.nextEligibleBox}>
              <Text style={styles.nextDateLabelGreen}>{t('home.nextEligibleDate')}</Text>
              <View style={styles.dateValueRow}>
                <View style={styles.brightGreenDot} />
                <Text style={styles.nextDateValueGreen}>
                  {td(currentDonor.nextEligibleStatus)}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={[styles.statsGridRow, stackMetrics && styles.statsGridStack]}>
          <HomeMetricCard
            title={t('home.totalDonationsTitle')}
            value={currentDonor.totalDonations}
            detail={t(currentDonor.totalDonations === 1 ? 'home.totalDonationsDetailOne' : 'home.totalDonationsDetailOther', { count: currentDonor.totalDonations.toLocaleString() })}
            tone="donations"
            stacked={stackMetrics}
            icon="water-outline"
            accessibilityHint={t('home.opensHistoryHint')}
            onPress={onNavigateToHistory}
          />
          <HomeMetricCard
            title={t('home.urgentRequestsTitle')}
            value={currentDonor.urgentRequestsCount}
            detail={t(currentDonor.matchedRequestsCount === 1 ? 'home.matchesDetailOne' : 'home.matchesDetailOther', { count: currentDonor.matchedRequestsCount.toLocaleString() })}
            share={currentDonor.matchedRequestsCount > 0 ? Math.min(1, currentDonor.urgentRequestsCount / currentDonor.matchedRequestsCount) : 0}
            tone="requests"
            stacked={stackMetrics}
            icon="pulse-outline"
            accessibilityHint={t('home.opensRequestsHint')}
            onPress={() => onNavigateToRequests?.()}
          />
        </View>

        {/* 4. ACTIVE BLOOD REQUESTS NEARBY SECTION */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleText}>{t('home.activeNearbyTitle')}</Text>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => onNavigateToRequests ? onNavigateToRequests() : Alert.alert(t('home.nearbyAlertTitle'), t('home.nearbyAlertBody', { count: requestsList.length }))}
          >
            <Text style={styles.seeAllLinkText}>{t('home.seeAll', { count: requestsList.length })}</Text>
          </TouchableOpacity>
        </View>

        {/* REQUESTS LIST */}
        <View style={styles.requestsListContainer}>
          {requestsList.length === 0 ? (
            <View style={styles.emptyRequestsBox}>
              <Ionicons name="checkmark-done-circle-outline" size={36} color="#10B981" />
              <Text style={styles.emptyRequestsTitle}>{t('home.noActiveNearbyTitle')}</Text>
              <Text style={styles.emptyRequestsSubtitle}>
                {t('home.noActiveNearbySubtitle')}
              </Text>
            </View>
          ) : (
            requestsList.map((item) => {
              const isEnRoute = item.status === 'en_route';
              const isCritical = item.priority === 'Critical';

              return (
                <View key={item.id} style={styles.requestCard}>
                  {/* Left Blood Group Badge */}
                  <View style={styles.requestBloodBadge}>
                    <Text style={styles.requestBloodText}>{item.bloodGroup}</Text>
                  </View>

                  {/* Center Details */}
                  <View style={styles.requestInfoCenter}>
                    <Text style={styles.requestHospitalTitle}>
                      {item.hospitalName}
                    </Text>
                    <View style={styles.requestTagsRow}>
                      <View
                        style={[
                          styles.priorityPill,
                          isCritical ? styles.priorityPillCritical : styles.priorityPillEmergency,
                        ]}
                      >
                        <Text
                          style={[
                            styles.priorityText,
                            isCritical ? styles.priorityTextCritical : styles.priorityTextEmergency,
                          ]}
                        >
                          {td(item.priority)}
                        </Text>
                      </View>
                      <Text style={styles.distanceMutedText}>{td(item.distance)}</Text>
                    </View>
                  </View>

                  {/* Right Action */}
                  <View style={styles.requestActionRight}>
                    {isEnRoute ? (
                      <View style={styles.enRouteBadge}>
                        <View style={styles.enRouteGreenDot} />
                        <Text style={styles.enRouteText}>{t('home.enRouteBadge')}</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.respondLinkBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t('home.respondToA11y', { hospital: item.hospitalName })}
                        activeOpacity={0.7}
                        onPress={() => handleRespondToRequest(item)}
                      >
                        <Text style={styles.respondLinkText}>{item.canAccept===false?t('home.view'):t('home.respond')}</Text>
                        <Ionicons name="chevron-forward" size={14} color="#961426" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>

      </ScrollView>

      <DonorBottomNav activeTab={activeTab} onSelect={handleTabPress} />

      {/* MODAL: EMERGENCY DONATION CONFIRMATION */}
      <AppBottomSheet
        visible={emergencyModalVisible}
        onClose={() => { if (!responding) setEmergencyModalVisible(false); }}
        busy={responding}
        dismissOnBackdropPress={!responding}
        accessibilityLabel={t('home.emergencySheetA11y')}
        maxHeight="88%"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalContentCard}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalEmergencyBadge}>
                <Text style={styles.modalEmergencyBadgeText}>{t('home.emergencyMatch')}</Text>
              </View>
              <TouchableOpacity
                onPress={() => setEmergencyModalVisible(false)}
                style={styles.modalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel={t('home.closeDetailsA11y')}
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalHospitalTitle}>
              {emergencyMatch?.hospitalName}
            </Text>
            <Text style={styles.modalDescription}>
              {emergencyMatch?.details ? td(emergencyMatch.details) : t('home.openToViewDetails')}
            </Text>

            <View style={styles.modalInfoBox}>
              <View style={styles.modalInfoItem}>
                <Ionicons name="location" size={16} color="#961426" />
                <Text style={styles.modalInfoText}>{t('home.distanceLine', { distance: emergencyMatch?.distance ? td(emergencyMatch.distance) : t('home.nearby') })}</Text>
              </View>
              <View style={styles.modalInfoItem}>
                <Ionicons name="water" size={16} color="#961426" />
                <Text style={styles.modalInfoText}>{t('home.targetGroupLine', { group: emergencyMatch?.bloodGroup || '', role: currentDonor.bloodGroup === 'O-' ? t('home.universalDonor') : t('home.matchingGroup') })}</Text>
              </View>
              <View style={styles.modalInfoItem}>
                <Ionicons name="shield-checkmark" size={16} color="#10B981" />
                <Text style={styles.modalInfoText}>{t('home.staffConfirmEligibility')}</Text>
              </View>
            </View>

            <View style={styles.modalActionButtons}>
              {emergencyMatch?.canAccept===false ? <Text style={{color:'#92400E',marginBottom:12,lineHeight:20}}>{emergencyMatch.acceptanceBlockedReason ? td(emergencyMatch.acceptanceBlockedReason) : t('home.intervalNotPassedError')}</Text> : null}
              {responseError ? <Text accessibilityRole="alert" style={{ color: '#961426', marginBottom: 12 }}>{responseError}</Text> : null}
              <TouchableOpacity
                style={[styles.modalConfirmBtn,emergencyMatch?.canAccept===false && {opacity:0.5}]}
                accessibilityRole="button"
                activeOpacity={0.85}
                disabled={responding || !emergencyMatch?.requestId || emergencyMatch.canAccept===false}
                onPress={() => emergencyMatch?.requestId && handleConfirmEnRoute(emergencyMatch.requestId)}
              >
                <Text style={styles.modalConfirmBtnText}>{responding ? t('home.savingResponse') : emergencyMatch?.canAccept===false ? t('home.recordedIntervalNotPassedBtn') : t('home.acceptAndGoEnRoute')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalCancelBtn}
                accessibilityRole="button"
                activeOpacity={0.8}
                onPress={() => setEmergencyModalVisible(false)}
              >
                <Text style={styles.modalCancelBtnText}>{t('home.declineForNow')}</Text>
              </TouchableOpacity>
            </View>
        </ScrollView>
      </AppBottomSheet>

      {/* MODAL: STANDARD BLOOD REQUEST RESPONSE */}
      <AppBottomSheet
        visible={responseModalVisible}
        onClose={() => { if (!responding) setResponseModalVisible(false); }}
        busy={responding}
        dismissOnBackdropPress={!responding}
        accessibilityLabel={t('home.responseSheetA11y')}
        maxHeight="88%"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalContentCard}>
            <View style={styles.modalHeaderRow}>
              <View
                style={[
                  styles.priorityPill,
                  selectedRequest?.priority === 'Critical'
                    ? styles.priorityPillCritical
                    : styles.priorityPillEmergency,
                ]}
              >
                <Text
                  style={[
                    styles.priorityText,
                    selectedRequest?.priority === 'Critical'
                      ? styles.priorityTextCritical
                      : styles.priorityTextEmergency,
                  ]}
                >
                  {t('home.priorityRequestBadge', { priority: selectedRequest?.priority ? td(selectedRequest.priority) : '' })}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setResponseModalVisible(false)}
                style={styles.modalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel={t('home.closeDetailsA11y')}
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalHospitalTitle}>
              {selectedRequest?.hospitalName}
            </Text>
            <Text style={styles.modalDescription}>
              {t('home.requestedUnitsDesc', { units: selectedRequest?.requiredUnits ?? 0 })}
            </Text>

            <View style={styles.modalInfoBox}>
              <View style={styles.modalInfoItem}>
                <Ionicons name="location" size={16} color="#961426" />
                <Text style={styles.modalInfoText}>{t('home.distanceLine', { distance: selectedRequest?.distance ? td(selectedRequest.distance) : '' })}</Text>
              </View>
              <View style={styles.modalInfoItem}>
                <Ionicons name="water" size={16} color="#961426" />
                <Text style={styles.modalInfoText}>{t('home.bloodTypeLine', { group: selectedRequest?.bloodGroup || '' })}</Text>
              </View>
            </View>

            <View style={styles.modalActionButtons}>
              {selectedRequest?.canAccept===false ? <Text style={{color:'#92400E',marginBottom:12,lineHeight:20}}>{selectedRequest.acceptanceBlockedReason ? td(selectedRequest.acceptanceBlockedReason) : t('home.intervalNotPassedError')}</Text> : null}
              <TouchableOpacity
                style={[styles.modalConfirmBtn,selectedRequest?.canAccept===false && {opacity:0.5}]}
                accessibilityRole="button"
                activeOpacity={0.85}
                onPress={() => selectedRequest && handleConfirmEnRoute(selectedRequest.id)}
                disabled={responding || selectedRequest?.canAccept===false}
              >
                <Text style={styles.modalConfirmBtnText}>{responding ? t('home.savingResponse') : selectedRequest?.canAccept===false ? t('home.recordedIntervalNotPassedBtn') : t('home.acceptAndMarkEnRoute')}</Text>
              </TouchableOpacity>

              {responseError ? <Text accessibilityRole="alert" style={{ color: '#961426', marginTop: 12 }}>{responseError}</Text> : null}

              <TouchableOpacity
                style={styles.modalCancelBtn}
                accessibilityRole="button"
                activeOpacity={0.8}
                onPress={() => setResponseModalVisible(false)}
              >
                <Text style={styles.modalCancelBtnText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
            </View>
        </ScrollView>
      </AppBottomSheet>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  headerLeft: {
    flex: 1,
  },
  welcomeSubtext: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
    paddingRight: 4,
  },
  userNameText: {
    ...typography.pageTitle,
    fontSize: 22,
    lineHeight: 28,
    color: '#0F172A',
    flexShrink: 1,
  },
  verifiedBadgeContainer: {
    marginLeft: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 8,
  },
  notificationBellBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.2,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notificationDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#961426',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  userAvatarBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#961426',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitialsText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingBottom: 24,
  },

  /* 1. EMERGENCY MATCH CARD */
  emergencyCard: {
    marginHorizontal: 18,
    marginTop: 4,
    borderRadius: 24,
    backgroundColor: '#961426',
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    shadowColor: '#961426',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 6,
  },
  emergencyCardBody: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
  },
  bgDecorativeCircleOne: {
    position: 'absolute',
    top: -54,
    right: -36,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  bgDecorativeCircleTwo: {
    position: 'absolute',
    bottom: -70,
    left: -40,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(64, 6, 16, 0.24)',
  },
  emergencyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  emergencyPillBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    flexWrap: 'wrap',
    rowGap: 4,
    maxWidth: '75%',
  },
  pulsingWhiteDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
    marginRight: 6,
  },
  pinIcon: {
    marginLeft: 8,
    marginRight: 2,
  },
  emergencyPillText: {
    ...typography.eyebrow,
    color: '#FFFFFF',
  },
  bloodTypeNeededBadge: {
    minWidth: 64,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bloodTypeNeededText: {
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  neededLabelText: {
    color: '#FCE7EA',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 1,
  },
  emergencyHospitalName: {
    fontSize: 21,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 16,
    letterSpacing: -0.3,
    lineHeight: 28,
  },
  emergencyDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
  },
  amberWarningDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#FBBF24',
    marginRight: 6,
  },
  emergencyDetailsText: {
    color: '#FCE7EA',
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
    lineHeight: 19,
  },
  emergencyActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(64, 6, 16, 0.28)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  respondNowButton: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  respondNowButtonText: {
    color: '#961426',
    fontSize: 15,
    fontWeight: '700',
  },
  arrowIcon: {
    marginLeft: 6,
  },
  dismissEmergencyBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* 2. DONATION ELIGIBILITY CARD (DARK) */
  eligibilityCard: {
    marginHorizontal: 18,
    marginTop: 14,
    borderRadius: 24,
    backgroundColor: '#09111E',
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    shadowColor: '#09111E',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 5,
  },
  eligibilityGlowTopRight: {
    position: 'absolute',
    top: -54,
    right: -36,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  eligibilityGlowBottomLeft: {
    position: 'absolute',
    bottom: -70,
    left: -40,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  eligibilityCardBody: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
  },
  eligibilityTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    rowGap: 8,
    columnGap: 8,
  },
  eligibilityLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  eligibilityLabelText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginLeft: 6,
  },
  qualifiedBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  greenQualifiedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 6,
  },
  qualifiedBadgeText: {
    color: '#34D399',
    fontSize: 10,
    fontWeight: '700',
  },
  checkStatusButton: {
    marginTop: 14,
    minHeight: 46,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  checkStatusButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.1,
    flexShrink: 1,
  },
  donorGroupBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    padding: 12,
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  donorBloodBadgeWrapper: {
    position: 'relative',
  },
  donorBloodBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FDF2F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  donorBloodBadgeText: {
    color: '#961426',
    fontSize: 18,
    fontWeight: '700',
  },
  badgeCheckCircle: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#10B981',
    borderWidth: 1.5,
    borderColor: '#09111E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  donorGroupInfo: {
    marginLeft: 12,
    flex: 1,
  },
  donorGroupNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    rowGap: 5,
  },
  donorGroupNameText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  rhPillBadge: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    marginLeft: 8,
  },
  rhPillText: {
    color: '#961426',
    fontSize: 10,
    fontWeight: '700',
  },
  authorityVerifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  authorityVerifiedText: {
    color: '#10B981',
    fontSize: 11.5,
    fontWeight: '600',
    marginLeft: 4,
  },
  eligibilityDateRow: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.26)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  lastDonationBox: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 12,
    padding: 12,
  },
  dateLabelMuted: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  dateValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  grayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#64748B',
    marginRight: 6,
  },
  dateValueTextWhite: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  nextEligibleBox: {
    flex: 1,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    borderRadius: 12,
    padding: 12,
  },
  nextDateLabelGreen: {
    color: '#34D399',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  brightGreenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 6,
  },
  nextDateValueGreen: {
    color: '#34D399',
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },

  statsGridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    marginHorizontal: 18,
    marginTop: 14,
  },
  statsGridStack: {
    flexDirection: 'column',
  },
  homeMetric: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 5,
    justifyContent: 'space-between',
  },
  homeMetricStacked: {
    flexBasis: 'auto',
  },
  metricPressed: {
    opacity: 0.88,
  },
  metricGlowTopRight: {
    position: 'absolute',
    top: -44,
    right: -32,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  metricGlowBottomLeft: {
    position: 'absolute',
    bottom: -48,
    left: -36,
    width: 130,
    height: 130,
    borderRadius: 65,
  },
  metricBody: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    gap: 12,
  },
  metricHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricShortcut: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  metricTitle: {
    ...typography.supporting,
    fontWeight: '600',
    color: '#FCE7EA',
    flex: 1,
  },
  metricReadout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 52,
  },
  metricValue: {
    flex: 1,
    color: colors.textWhite,
    fontSize: 42,
    lineHeight: 48,
    fontWeight: '700',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  metricEmblem: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    backgroundColor: 'rgba(255, 255, 255, 0.13)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricStrip: {
    marginTop: 'auto',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 6,
    minHeight: 42,
    justifyContent: 'center',
    borderTopWidth: 1,
  },
  metricDetail: {
    ...typography.timestamp,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  metricTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  metricFill: {
    height: '100%',
    borderRadius: 2,
  },
  noticeCard: {
    marginHorizontal: 18,
    marginBottom: 14,
    padding: 18,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  noticeCardTitle: {
    ...typography.cardTitle,
    color: '#0F172A',
  },
  noticeCardDesc: {
    ...typography.description,
    color: '#64748B',
    marginTop: 6,
  },
  noticeErrorText: {
    ...typography.description,
    color: '#961426',
  },
  noticeActionBtn: {
    alignSelf: 'flex-start',
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FDF2F4',
    borderWidth: 1,
    borderColor: '#F2C2CB',
  },
  noticeActionText: {
    ...typography.label,
    fontSize: 13,
    color: '#961426',
  },

  /* 4. ACTIVE BLOOD REQUESTS SECTION */
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 18,
    marginTop: 24,
    marginBottom: 12,
    gap: 10,
  },
  sectionTitleText: {
    ...typography.sectionHeading,
    color: '#0F172A',
    flex: 1,
  },
  seeAllLinkText: {
    ...typography.label,
    color: '#961426',
  },
  requestsListContainer: {
    marginHorizontal: 18,
  },
  requestCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  requestBloodBadge: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#FDF2F4',
    borderWidth: 1,
    borderColor: '#F2C2CB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestBloodText: {
    color: '#961426',
    fontSize: 16,
    fontWeight: '700',
  },
  requestInfoCenter: {
    flex: 1,
    marginLeft: 10,
    marginRight: 6,
    minWidth: 0,
  },
  requestHospitalTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    lineHeight: 20,
  },
  requestTagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    flexWrap: 'wrap',
    rowGap: 5,
  },
  priorityPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  priorityPillEmergency: {
    backgroundColor: '#F9E4E8',
  },
  priorityPillCritical: {
    backgroundColor: '#FEF3C7',
  },
  priorityText: {
    ...typography.badge,
  },
  priorityTextEmergency: {
    color: '#961426',
  },
  priorityTextCritical: {
    color: '#92400E',
  },
  distanceMutedText: {
    color: '#64748B',
    fontSize: 12,
    marginLeft: 8,
    fontWeight: '500',
  },
  requestActionRight: {
    alignItems: 'flex-end',
  },
  respondLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    minHeight: 44,
  },
  respondLinkText: {
    ...typography.label,
    color: '#961426',
    marginRight: 2,
  },
  enRouteBadge: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  enRouteGreenDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#10B981',
    marginRight: 5,
  },
  enRouteText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },

  /* MODALS */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContentCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 36,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalEmergencyBadge: {
    backgroundColor: '#F9E4E8',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  modalEmergencyBadgeText: {
    color: '#961426',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  modalCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHospitalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 14,
  },
  modalDescription: {
    ...typography.description,
    color: '#64748B',
    marginTop: 6,
  },
  modalInfoBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    marginTop: 16,
    gap: 8,
  },
  modalInfoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalInfoText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '600',
  },
  modalActionButtons: {
    marginTop: 20,
    gap: 10,
  },
  modalConfirmBtn: {
    backgroundColor: '#961426',
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  modalCancelBtn: {
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  modalCancelBtnText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '700',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#FFFFFF',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  emptyRequestsBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  emptyRequestsTitle: {
    ...typography.cardTitle,
    color: '#0F172A',
    marginTop: 10,
  },
  emptyRequestsSubtitle: {
    ...typography.supporting,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
  },
});

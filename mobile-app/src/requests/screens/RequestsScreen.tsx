// src/requests/screens/RequestsScreen.tsx
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../../theme/tokens';
import DonorBottomNav, { DonorTab } from '../../components/DonorBottomNav';
import {
  RequestsHeader,
  RequestsTabs,
  AlertRequestCard,
  DonationRecommendationCard,
  ActiveMissionCard,
  MissionProgressCard,
  FastPassTokenCard,
  NotifyCoordinatorModal,
  RequestDetailModal,
} from '../components';
import { useBloodRequests } from '../hooks/useBloodRequests';
import { useLanguage } from '../../i18n';
import { RequestTabType } from '../types/requests';

interface RequestsScreenProps {
  initialTab?: RequestTabType;
  initialRequestId?: string;
  onNavigateTab?: (tab: DonorTab) => void;
  onNavigateToProfile?: () => void;
}

export const RequestsScreen: React.FC<RequestsScreenProps> = ({
  initialTab = 'alerts',
  initialRequestId,
  onNavigateTab,
  onNavigateToProfile,
}) => {
  const { t, td } = useLanguage();
  const {
    activeTab,
    setActiveTab,
    data,
    loading,
    error,
    refreshing,
    refresh,
    selectedRequest,
    responseError,
    responding,
    locating,
    directionsError,
    isDetailModalOpen,
    isCoordinatorModalOpen,
    setIsCoordinatorModalOpen,
    handleOpenDetails,
    handleCloseDetails,
    handleRespondToRequest,
    handleOpenDirections,
    handleCallCoordinator,
    handleSendCoordinatorNotification,
  } = useBloodRequests(initialTab, initialRequestId);

  const handleTabPress = (tab: DonorTab) => {
    if (tab !== 'Requests' && onNavigateTab) {
      onNavigateTab(tab);
    }
  };

  if (isDetailModalOpen) {
    return <RequestDetailModal
      request={selectedRequest}
      onClose={handleCloseDetails}
      onRespond={handleRespondToRequest}
      error={responseError}
      responding={responding}
      feedError={error}
      refreshing={refreshing || loading}
      onRefresh={refresh}
      onNavigate={tab => {
        if (responding) return;
        handleCloseDetails();
        handleTabPress(tab);
      }}
    />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />

      {/* Screen Header */}
      <RequestsHeader
        initials={data?.donorInitials || 'D'}
        onAvatarPress={onNavigateToProfile}
      />

      {/* Segmented Control Switcher */}
      <RequestsTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alertsCount={data?.alerts.length ?? 0}
        activeCount={data?.activeCount ?? 0}
      />

      {/* Main Content Area */}
      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#961426" />
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor="#961426"
              colors={['#961426']}
            />
          }
        >
          {error ? <View style={styles.emptyMissionCard}><Text accessibilityRole="alert" style={styles.emptyMissionDesc}>{td(error)}</Text><TouchableOpacity accessibilityRole="button" onPress={refresh}><Text style={styles.browseButtonText}>{t('common.tryAgain')}</Text></TouchableOpacity></View> : null}
          {activeTab === 'alerts' ? (
            /* ================= WINDOW 1: NEW ALERTS ================= */
            <View style={styles.alertsContainer}>
              {data?.alerts.map((item) => (
                <AlertRequestCard
                  key={item.id}
                  item={item}
                  onPress={handleOpenDetails}
                />
              ))}

              {!error && data && !data.alerts.length ? <View style={styles.emptyMissionCard}>
                <Text style={styles.emptyMissionTitle}>{data.emptyState?.title ? td(data.emptyState.title) : t('requests.noMatchingTitle')}</Text>
                <Text style={styles.emptyMissionDesc}>{data.emptyState?.message ? td(data.emptyState.message) : t('requests.noMatchingDesc')}</Text>
                {data.emptyState?.action ? <TouchableOpacity accessibilityRole="button" style={styles.browseButton} onPress={() => data.emptyState?.action === 'active' ? setActiveTab('active') : onNavigateToProfile?.()}><Text style={styles.browseButtonText}>{data.emptyState.action === 'active' ? t('home.viewActiveRequest') : t('home.openProfile')}</Text></TouchableOpacity> : null}
              </View> : null}

              {/* Bottom Reminder Note */}
              <DonationRecommendationCard />
            </View>
          ) : (
            /* ================= WINDOW 2: ACTIVE MISSION ================= */
            <View style={styles.activeContainer}>
              {data?.activeMission ? (
                <>
                  {/* Top Dispatch Mission Card */}
                  <ActiveMissionCard
                    mission={data.activeMission}
                    locating={locating}
                    onDirectionsPress={handleOpenDirections}
                    onCoordinatorPress={() => setIsCoordinatorModalOpen(true)}
                  />
                  {directionsError ? <Text accessibilityRole="alert" style={{ color: '#961426', lineHeight: 21, marginBottom: 16 }}>{directionsError}</Text> : null}

                  {/* Mission Progress Vertical Stepper */}
                  <MissionProgressCard steps={data.activeMission.steps} />

                  {/* Fast Pass Token Card */}
                  <FastPassTokenCard token={data.activeMission.fastPassToken} />

                  {/* Unable to make it? Notify Coordinator footer */}
                  <View style={styles.footerLinkContainer}>
                    <Text style={styles.footerLinkText}>{t('requests.unableToMakeIt')}</Text>
                    <TouchableOpacity
                      onPress={() => setIsCoordinatorModalOpen(true)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                    >
                      <Text style={styles.notifyLinkText}>{t('requests.notifyCoordinator')}</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <View style={styles.emptyMissionCard}>
                  <View style={styles.emptyIconCircle}>
                    <Ionicons name="shield-checkmark-outline" size={38} color="#94A3B8" />
                  </View>
                  <Text style={styles.emptyMissionTitle}>{t('requests.noActiveMissionTitle')}</Text>
                  <Text style={styles.emptyMissionDesc}>
                    {t('requests.noActiveMissionDesc')}
                  </Text>
                  <TouchableOpacity
                    style={styles.browseButton}
                    onPress={() => setActiveTab('alerts')}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.browseButtonText}>{t('requests.browseAvailableAlerts')}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}

      {/* Bottom Navigation Bar */}
      <DonorBottomNav activeTab="Requests" onSelect={handleTabPress} />

      {/* Notify Coordinator Modal */}
      <NotifyCoordinatorModal
        visible={isCoordinatorModalOpen}
        coordinatorName={data?.activeMission?.coordinatorName}
        coordinatorPhone={data?.activeMission?.coordinatorPhone}
        onClose={() => setIsCoordinatorModalOpen(false)}
        onSubmit={handleSendCoordinatorNotification}
        onCall={handleCallCoordinator}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertsContainer: {
    flex: 1,
  },
  activeContainer: {
    flex: 1,
  },
  footerLinkContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 20,
  },
  footerLinkText: {
    ...typography.supporting,
    color: '#475569',
    fontWeight: '500',
  },
  notifyLinkText: {
    ...typography.supporting,
    color: '#961426',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  emptyMissionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyMissionTitle: {
    ...typography.sectionHeading,
    color: '#0F172A',
    marginBottom: 8,
  },
  emptyMissionDesc: {
    ...typography.description,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  browseButton: {
    backgroundColor: '#961426',
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 10,
  },
  browseButtonText: {
    ...typography.button,
    fontSize: 14,
    color: '#FFFFFF',
  },
});
export default RequestsScreen;

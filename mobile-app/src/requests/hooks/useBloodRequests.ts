// src/requests/hooks/useBloodRequests.ts
import { useEffect, useState, useRef } from 'react';
import { useDonorActivity } from '../../context/DonorActivityContext';
import { Alert, Linking } from 'react-native';
import { unavailableReason } from '../utils/requestProgress';
import { useDirections } from './useDirections';
import { useLanguage } from '../../i18n';
import { RequestTabType, AlertRequestItem } from '../types/requests';
import {
  respondToAlertRequest,
  notifyMissionCoordinator,
} from '../services/requestsService';

export function useBloodRequests(initialTab: RequestTabType = 'alerts', initialRequestId?: string) {
  const { language, t, td } = useLanguage();
  const [activeTab, setActiveTab] = useState<RequestTabType>(initialTab);
  useEffect(() => { setActiveTab(initialTab); }, [initialTab]);
  const { data, loading, error, refresh: reloadFeed } = useDonorActivity();
  const [refreshing, setRefreshing] = useState(!!initialRequestId);
  const [responseError, setResponseError] = useState<string | null>(null);
  const [responding, setResponding] = useState<'accepted' | 'declined' | null>(null);
  const pending = useRef(false);
  const { locating, directionsError, handleOpenDirections } = useDirections(activeTab === 'active' ? data?.activeMission?.location : null);

  // Modals state
  const [selectedId, setSelectedId] = useState<string | null>(initialRequestId ?? null);
  useEffect(() => {
    if (initialRequestId) void reloadFeed().finally(() => setRefreshing(false));
  }, [initialRequestId, reloadFeed]);
  const selectedRequest = data?.alerts?.find(item => item.id === selectedId) ?? null;
  const isDetailModalOpen = selectedId !== null;
  const [isCoordinatorModalOpen, setIsCoordinatorModalOpen] = useState(false);

  const loadData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      await reloadFeed();
    } finally {
      setRefreshing(false);
    }
  };

  const handleOpenDetails = (request: AlertRequestItem) => {
    setResponseError(null);
    setSelectedId(request.id);
    void loadData(true);
  };

  const handleCloseDetails = () => {
    if (!pending.current) setSelectedId(null);
  };

  const handleRespondToRequest = async (request: AlertRequestItem, status: 'accepted' | 'declined' = 'accepted') => {
    if (pending.current || refreshing || error || unavailableReason(request, language)) return;
    if (status === 'accepted' && request.canAccept === false) {
      setResponseError(
        request.acceptanceBlockedReason ? td(request.acceptanceBlockedReason) : t('home.intervalNotPassedError'),
      );
      return;
    }
    pending.current = true;
    setResponding(status); setResponseError(null);
    try {
      await respondToAlertRequest(request.id, status);
      setSelectedId(null);
      await loadData(false);
      if (status === 'declined') return;
      setActiveTab('active');
      Alert.alert(
        t('mission.initiatedTitle'),
        t('mission.initiatedBody', { hospital: request.hospitalName }),
        [
          {
            text: t('mission.viewActiveMissionBtn'),
            onPress: () => setActiveTab('active'),
          },
        ]
      );
    } catch (err) {
      setResponseError(err instanceof Error ? td(err.message) : t('home.responseSaveError'));
    } finally {
      pending.current = false;
      setResponding(null);
    }
  };

  const handleCallCoordinator = () => {
    const phone = data?.activeMission?.coordinatorPhone;
    if (!phone) { Alert.alert(t('mission.contactUnavailableTitle'), t('mission.contactUnavailableBody')); return; }
    Alert.alert(
      t('mission.contactCoordinatorTitle'),
      t('mission.contactCoordinatorBody', { phone }),
      [
        {
          text: t('mission.callNow'),
          onPress: () => Linking.openURL(`tel:${phone}`).catch(() => {}),
        },
        { text: t('common.cancel'), style: 'cancel' },
      ]
    );
  };

  const handleSendCoordinatorNotification = async (reason: string) => {
    if (data?.activeMission) {
      try {
        await notifyMissionCoordinator(data.activeMission.id, reason);
        setIsCoordinatorModalOpen(false);
        Alert.alert(t('mission.notificationSentTitle'), t('mission.notificationSentBody'));
      } catch {
        Alert.alert(t('mission.notificationErrorTitle'), t('mission.notificationErrorBody'));
      }
    }
  };

  return {
    activeTab,
    setActiveTab,
    data,
    loading,
    error,
    refreshing,
    reload: () => loadData(false),
    refresh: () => loadData(true),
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
  };
}

export type BloodRequestsState = ReturnType<typeof useBloodRequests>;

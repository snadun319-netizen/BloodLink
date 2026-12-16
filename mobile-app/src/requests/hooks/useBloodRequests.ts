// src/requests/hooks/useBloodRequests.ts
import { useEffect, useState, useRef } from 'react';
import { useDonorActivity } from '../../context/DonorActivityContext';
import { Alert, Linking } from 'react-native';
import { unavailableReason } from '../utils/requestProgress';
import { useDirections } from './useDirections';
import { RequestTabType, AlertRequestItem } from '../types/requests';
import {
  respondToAlertRequest,
  notifyMissionCoordinator,
} from '../services/requestsService';

export function useBloodRequests(initialTab: RequestTabType = 'alerts', initialRequestId?: string) {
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
    if (pending.current || refreshing || error || unavailableReason(request)) return;
    if (status === 'accepted' && request.canAccept === false) {
      setResponseError(request.acceptanceBlockedReason || 'Your recorded donation interval has not passed. See your next eligible date in Profile.');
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
        'Mission Initiated',
        `Thank you for responding! You have been marked en route to ${request.hospitalName}.`,
        [
          {
            text: 'View Active Mission',
            onPress: () => setActiveTab('active'),
          },
        ]
      );
    } catch (err) {
      setResponseError(err instanceof Error ? err.message : 'Your response could not be saved. Please try again.');
    } finally {
      pending.current = false;
      setResponding(null);
    }
  };

  const handleCallCoordinator = () => {
    const phone = data?.activeMission?.coordinatorPhone;
    if (!phone) { Alert.alert('Contact unavailable', 'This institution has not provided a coordinator phone number.'); return; }
    Alert.alert(
      'Contact Coordinator',
      `Call Hospital Dispatch Coordinator at ${phone}?`,
      [
        {
          text: 'Call Now',
          onPress: () => Linking.openURL(`tel:${phone}`).catch(() => {}),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleSendCoordinatorNotification = async (reason: string) => {
    if (data?.activeMission) {
      try {
        await notifyMissionCoordinator(data.activeMission.id, reason);
        setIsCoordinatorModalOpen(false);
        Alert.alert('Notification Sent', 'The hospital coordinator has been notified of your status.');
      } catch {
        Alert.alert('Error', 'Unable to send notification to coordinator. Please try again.');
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

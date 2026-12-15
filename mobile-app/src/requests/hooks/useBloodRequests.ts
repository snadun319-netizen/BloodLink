// src/requests/hooks/useBloodRequests.ts
import { useEffect, useState } from 'react';
import { useDonorActivity } from '../../context/DonorActivityContext';
import { Alert, Linking } from 'react-native';
import { bankDirectionsUrl } from '../utils/directions';
import { RequestTabType, AlertRequestItem } from '../types/requests';
import {
  respondToAlertRequest,
  notifyMissionCoordinator,
} from '../services/requestsService';

export function useBloodRequests(initialTab: RequestTabType = 'alerts') {
  const [activeTab, setActiveTab] = useState<RequestTabType>(initialTab);
  useEffect(() => { setActiveTab(initialTab); }, [initialTab]);
  const { data, loading, error, refresh: reloadFeed } = useDonorActivity();
  const [refreshing, setRefreshing] = useState(false);
  const [responseError, setResponseError] = useState<string | null>(null);
  const [responding, setResponding] = useState(false);
  const [directionsError, setDirectionsError] = useState<string | null>(null);

  // Modals state
  const [selectedRequest, setSelectedRequest] = useState<AlertRequestItem | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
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
    setSelectedRequest(request);
    setIsDetailModalOpen(true);
  };

  const handleCloseDetails = () => {
    setIsDetailModalOpen(false);
  };

  const handleRespondToRequest = async (request: AlertRequestItem) => {
    if (responding) return;
    if (request.canAccept === false) {
      setResponseError(request.acceptanceBlockedReason || 'Your recorded donation interval has not passed. See your next eligible date in Profile.');
      return;
    }
    setResponding(true); setResponseError(null);
    try {
      await respondToAlertRequest(request.id, 'accepted');
      setIsDetailModalOpen(false);
      await loadData(false);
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
      setResponding(false);
    }
  };

  const handleOpenDirections = () => {
    setDirectionsError(null);
    const mission = data?.activeMission;
    const url = bankDirectionsUrl(mission?.location);
    if (!mission || !url) {
      setDirectionsError('This blood bank has not provided a map location. Please contact the coordinator for directions.');
      return;
    }
    // Open directly from the tap: Alert.alert does not display on web, and
    // delaying window.open behind a dialog can lose the browser's user gesture.
    Linking.openURL(url).catch(() => {
      setDirectionsError('We could not open Google Maps. Please try Directions again or contact the coordinator.');
    });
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

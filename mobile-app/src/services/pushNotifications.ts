import { PermissionsAndroid, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import {
  AuthorizationStatus,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  registerDeviceForRemoteMessages,
  requestPermission as requestFcmPermission,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import { api, getApiUrl } from './api';
import {
  createPushNotificationManager,
  extractPushPayload,
  PushNotificationPayload,
} from './pushNotificationManager';

const PUSH_DEVICE_ID_KEY = 'bloodlink_push_device_id';
const ANDROID_CHANNEL_ID = 'bloodlink-requests';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

let backgroundHandlerRegistered = false;

export function registerBackgroundPushHandler(): void {
  if (backgroundHandlerRegistered) return;
  backgroundHandlerRegistered = true;
  try {
    setBackgroundMessageHandler(getMessaging(), async () => {
      // Background/quit system notifications are rendered by FCM from the server notification payload.
      // Never log device tokens or sensitive details here.
    });
  } catch {
    // Expected in Expo Go or environments without native Firebase initialization.
  }
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'BloodLink Alerts',
    description: 'Blood donation matching requests and account alerts',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#961426',
    sound: 'default',
  });
}

async function requestPermission(): Promise<boolean> {
  if (Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version >= 33) {
    const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
      return false;
    }
  }
  const authStatus = await requestFcmPermission(getMessaging());
  const fcmAuthorized = authStatus === AuthorizationStatus.AUTHORIZED
    || authStatus === AuthorizationStatus.PROVISIONAL;
  if (!fcmAuthorized) return false;
  const localPerms = await Notifications.requestPermissionsAsync();
  return localPerms.granted || localPerms.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL || Platform.OS === 'android';
}

const manager = createPushNotificationManager({
  messaging: {
    isSupported: () => Platform.OS === 'android' || Platform.OS === 'ios',
    ensureAndroidChannel,
    requestPermission,
    async getFcmToken() {
      const m = getMessaging();
      if (Platform.OS === 'ios') {
        await registerDeviceForRemoteMessages(m);
      }
      const token = await getToken(m);
      return token || null;
    },
    onTokenRefresh(listener) {
      return onTokenRefresh(getMessaging(), listener);
    },
    onForegroundMessage(listener) {
      return onMessage(getMessaging(), async remoteMessage => {
        listener(extractPushPayload(remoteMessage?.data as Record<string, unknown> | undefined));
      });
    },
    onNotificationOpened(listener) {
      const unsubFcm = onNotificationOpenedApp(getMessaging(), remoteMessage => {
        listener(extractPushPayload(remoteMessage?.data as Record<string, unknown> | undefined));
      });
      const subLocal = Notifications.addNotificationResponseReceivedListener(response => {
        const data = response.notification.request.content.data as Record<string, unknown> | undefined;
        listener(extractPushPayload(data));
      });
      return () => {
        unsubFcm();
        subLocal.remove();
      };
    },
    async getInitialNotification() {
      const remote = await getInitialNotification(getMessaging());
      if (remote) {
        return extractPushPayload(remote.data as Record<string, unknown> | undefined);
      }
      const local = await Notifications.getLastNotificationResponseAsync();
      if (local) {
        return extractPushPayload(local.notification.request.content.data as Record<string, unknown> | undefined);
      }
      return null;
    },
    async presentLocalNotification(payload: PushNotificationPayload) {
      // Keep lock-screen / foreground banner free of sensitive health or location data.
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'BloodLink',
          body: 'You have a new BloodLink notification. Open the app to view it.',
          data: payload as Record<string, unknown>,
          sound: 'default',
        },
        trigger: Platform.OS === 'android' ? { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1, channelId: ANDROID_CHANNEL_ID } : null,
      });
    },
  },
  storage: {
    getDeviceId: () => SecureStore.getItemAsync(PUSH_DEVICE_ID_KEY),
    setDeviceId: id => SecureStore.setItemAsync(PUSH_DEVICE_ID_KEY, id),
    clearDeviceId: () => SecureStore.deleteItemAsync(PUSH_DEVICE_ID_KEY),
  },
  backend: {
    registerDevice: async token => {
      const res = await api.authPost<{ device: { id: string } }>('/notifications/devices', { token });
      return res.data;
    },
    async unregisterDevice(deviceId: string, accessTokenOverride?: string | null) {
      if (accessTokenOverride) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
        const response = await fetch(getApiUrl(`/notifications/devices/${encodeURIComponent(deviceId)}`), {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessTokenOverride}` },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Device unregistration failed');
        } finally { clearTimeout(timeout); }
        return;
      }
      await api.authDelete(`/notifications/devices/${encodeURIComponent(deviceId)}`);
    },
  },
});

export const registerPushDeviceForDonor = manager.registerForDonor;
export const unregisterPushDeviceOnLogout = manager.unregisterOnLogout;
export const startPushNotificationListeners = manager.startNotificationListeners;
export type { PushTargetScreen, PushNotificationPayload, PushRegistrationState } from './pushNotificationManager';

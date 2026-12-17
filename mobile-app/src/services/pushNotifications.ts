import { NativeModules, PermissionsAndroid, Platform, TurboModuleRegistry } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import type * as FirebaseMessagingModule from '@react-native-firebase/messaging';
import { api, getApiUrl } from './api';
import {
  createPushNotificationManager,
  extractPushPayload,
  PushNotificationPayload,
} from './pushNotificationManager';

const PUSH_DEVICE_ID_KEY = 'bloodlink_push_device_id';
const ANDROID_CHANNEL_ID = 'bloodlink-requests';

let firebaseMessagingCache: typeof FirebaseMessagingModule | null | undefined;

function hasNativeFirebaseModule(): boolean {
  try {
    return Boolean(
      TurboModuleRegistry.get?.('NativeRNFBTurboApp') ||
      NativeModules?.RNFBAppModule ||
      NativeModules?.RNFBMessagingModule,
    );
  } catch {
    return false;
  }
}

function loadFirebaseMessaging(): typeof FirebaseMessagingModule | null {
  if (firebaseMessagingCache !== undefined) return firebaseMessagingCache;
  if (!hasNativeFirebaseModule()) {
    firebaseMessagingCache = null;
    return null;
  }
  try {
    // Load Firebase lazily so Expo Go (which does not bundle NativeRNFBTurboApp) never crashes on startup.
    firebaseMessagingCache =
      require('@react-native-firebase/messaging') as typeof FirebaseMessagingModule;
  } catch {
    firebaseMessagingCache = null;
  }
  return firebaseMessagingCache;
}

try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
} catch {
  // Ignore when notification presentation handler is unavailable in Expo Go.
}

let backgroundHandlerRegistered = false;

export function registerBackgroundPushHandler(): void {
  if (backgroundHandlerRegistered) return;
  backgroundHandlerRegistered = true;
  const fcm = loadFirebaseMessaging();
  if (!fcm) return;
  try {
    fcm.setBackgroundMessageHandler(fcm.getMessaging(), async () => {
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
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#961426',
    sound: 'default',
  });
}

async function requestPermission(): Promise<boolean> {
  const fcm = loadFirebaseMessaging();
  if (!fcm) return false;
  if (Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version >= 33) {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
      return false;
    }
  }
  const authStatus = await fcm.requestPermission(fcm.getMessaging());
  const fcmAuthorized =
    authStatus === fcm.AuthorizationStatus.AUTHORIZED ||
    authStatus === fcm.AuthorizationStatus.PROVISIONAL;
  if (!fcmAuthorized) return false;
  const localPerms = await Notifications.requestPermissionsAsync();
  return (
    localPerms.granted ||
    localPerms.ios?.status === IosAuthorizationStatus.PROVISIONAL ||
    Platform.OS === 'android'
  );
}

const manager = createPushNotificationManager({
  messaging: {
    isSupported: () =>
      (Platform.OS === 'android' || Platform.OS === 'ios') && loadFirebaseMessaging() !== null,
    ensureAndroidChannel,
    requestPermission,
    async getFcmToken() {
      const fcm = loadFirebaseMessaging();
      if (!fcm) return null;
      const m = fcm.getMessaging();
      if (Platform.OS === 'ios') {
        await fcm.registerDeviceForRemoteMessages(m);
      }
      const token = await fcm.getToken(m);
      return token || null;
    },
    onTokenRefresh(listener) {
      const fcm = loadFirebaseMessaging();
      if (!fcm) return () => {};
      return fcm.onTokenRefresh(fcm.getMessaging(), listener);
    },
    onForegroundMessage(listener) {
      const fcm = loadFirebaseMessaging();
      if (!fcm) return () => {};
      return fcm.onMessage(fcm.getMessaging(), async (remoteMessage) => {
        listener(extractPushPayload(remoteMessage?.data as Record<string, unknown> | undefined));
      });
    },
    onNotificationOpened(listener) {
      const fcm = loadFirebaseMessaging();
      const unsubFcm = fcm
        ? fcm.onNotificationOpenedApp(fcm.getMessaging(), (remoteMessage) => {
            listener(
              extractPushPayload(remoteMessage?.data as Record<string, unknown> | undefined),
            );
          })
        : () => {};
      const subLocal = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as
          Record<string, unknown> | undefined;
        listener(extractPushPayload(data));
      });
      return () => {
        unsubFcm();
        subLocal.remove();
      };
    },
    async getInitialNotification() {
      const fcm = loadFirebaseMessaging();
      const remote = fcm ? await fcm.getInitialNotification(fcm.getMessaging()) : null;
      if (remote) {
        return extractPushPayload(remote.data as Record<string, unknown> | undefined);
      }
      const local = await Notifications.getLastNotificationResponseAsync();
      if (local) {
        return extractPushPayload(
          local.notification.request.content.data as Record<string, unknown> | undefined,
        );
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
        trigger:
          Platform.OS === 'android'
            ? {
                type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
                seconds: 1,
                channelId: ANDROID_CHANNEL_ID,
              }
            : null,
      });
    },
  },
  storage: {
    getDeviceId: () => SecureStore.getItemAsync(PUSH_DEVICE_ID_KEY),
    setDeviceId: (id) => SecureStore.setItemAsync(PUSH_DEVICE_ID_KEY, id),
    clearDeviceId: () => SecureStore.deleteItemAsync(PUSH_DEVICE_ID_KEY),
  },
  backend: {
    registerDevice: async (token) => {
      const res = await api.authPost<{ device: { id: string } }>('/notifications/devices', {
        token,
      });
      return res.data;
    },
    async unregisterDevice(deviceId: string, accessTokenOverride?: string | null) {
      if (accessTokenOverride) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          const response = await fetch(
            getApiUrl(`/notifications/devices/${encodeURIComponent(deviceId)}`),
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${accessTokenOverride}` },
              signal: controller.signal,
            },
          );
          if (!response.ok) throw new Error('Device unregistration failed');
        } finally {
          clearTimeout(timeout);
        }
        return;
      }
      await api.authDelete(`/notifications/devices/${encodeURIComponent(deviceId)}`);
    },
  },
});

export const registerPushDeviceForDonor = manager.registerForDonor;
export const unregisterPushDeviceOnLogout = manager.unregisterOnLogout;
export const startPushNotificationListeners = manager.startNotificationListeners;
export type {
  PushTargetScreen,
  PushNotificationPayload,
  PushRegistrationState,
} from './pushNotificationManager';

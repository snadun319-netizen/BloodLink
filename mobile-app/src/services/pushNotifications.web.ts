import type {
  PushNotificationPayload,
  PushRegistrationState,
  PushTargetScreen,
} from './pushNotificationManager';

export function registerBackgroundPushHandler(): void {
  // Web preview uses the in-app notification inbox instead of native FCM.
}

export async function registerPushDeviceForDonor(): Promise<PushRegistrationState> {
  return { status: 'unavailable', reason: 'Native FCM is not used in browser preview' };
}

export async function unregisterPushDeviceOnLogout(): Promise<void> {}

export function startPushNotificationListeners(
  _onNavigate: (target: PushTargetScreen, payload: PushNotificationPayload) => void,
): () => void {
  return () => {};
}

export type {
  PushTargetScreen,
  PushNotificationPayload,
  PushRegistrationState,
} from './pushNotificationManager';

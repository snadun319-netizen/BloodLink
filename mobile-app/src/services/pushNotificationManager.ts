export type PushTargetScreen = 'Notifications' | 'Requests';

export interface PushNotificationPayload {
  notificationId?: string;
  requestId?: string;
}

export interface PushRegistrationState {
  status: 'registered' | 'permission_denied' | 'unavailable' | 'failed';
  deviceId?: string;
  reason?: string;
}

export interface PushMessagingAdapter {
  isSupported(): boolean;
  ensureAndroidChannel(): Promise<void>;
  requestPermission(): Promise<boolean>;
  getFcmToken(): Promise<string | null>;
  onTokenRefresh(listener: (token: string) => void): () => void;
  onForegroundMessage(listener: (payload: PushNotificationPayload) => void): () => void;
  onNotificationOpened(listener: (payload: PushNotificationPayload) => void): () => void;
  getInitialNotification(): Promise<PushNotificationPayload | null>;
  presentLocalNotification(payload: PushNotificationPayload): Promise<void>;
}

export interface PushStorageAdapter {
  getDeviceId(): Promise<string | null>;
  setDeviceId(deviceId: string): Promise<void>;
  clearDeviceId(): Promise<void>;
}

export interface PushBackendAdapter {
  registerDevice(token: string): Promise<{ device: { id: string } }>;
  unregisterDevice(deviceId: string, accessTokenOverride?: string | null): Promise<void>;
}

export function resolveNotificationTarget(
  payload?: PushNotificationPayload | null,
): PushTargetScreen {
  if (payload?.requestId) return 'Requests';
  return 'Notifications';
}

export function extractPushPayload(data?: Record<string, unknown> | null): PushNotificationPayload {
  if (!data || typeof data !== 'object') return {};
  return {
    notificationId:
      typeof data.notificationId === 'string' && data.notificationId
        ? data.notificationId
        : undefined,
    requestId: typeof data.requestId === 'string' && data.requestId ? data.requestId : undefined,
  };
}

export function createPushNotificationManager(deps: {
  messaging: PushMessagingAdapter;
  storage: PushStorageAdapter;
  backend: PushBackendAdapter;
}) {
  let stopRefreshListener: (() => void) | null = null;
  let stopForegroundListener: (() => void) | null = null;
  let stopOpenedListener: (() => void) | null = null;
  let tapHandler: ((target: PushTargetScreen, payload: PushNotificationPayload) => void) | null =
    null;
  let listenerGeneration = 0;
  let lastOpenedKey = '';
  function navigate(payload: PushNotificationPayload) {
    const key = `${payload.notificationId || ''}:${payload.requestId || ''}`;
    if (key !== ':' && key === lastOpenedKey) return;
    lastOpenedKey = key;
    tapHandler?.(resolveNotificationTarget(payload), payload);
  }

  let generation = 0;
  let logoutToken: string | null | undefined;
  let registration: Promise<PushRegistrationState> | null = null;
  let tokenWork: Promise<unknown> = Promise.resolve();

  function syncToken(
    token: string,
    expectedGeneration = generation,
  ): Promise<PushRegistrationState> {
    const work = tokenWork.then(() => syncTokenNow(token, expectedGeneration));
    tokenWork = work.catch(() => {});
    return work;
  }
  async function syncTokenNow(
    token: string,
    expectedGeneration: number,
  ): Promise<PushRegistrationState> {
    if (!token || token.length < 20) {
      return { status: 'failed', reason: 'Invalid FCM registration token' };
    }
    if (expectedGeneration !== generation) return { status: 'unavailable' };
    const previousDeviceId = await deps.storage.getDeviceId();
    const res = await deps.backend.registerDevice(token);
    const deviceId = res?.device?.id;
    if (!deviceId) {
      return { status: 'failed', reason: 'Server did not return a device ID' };
    }
    if (expectedGeneration !== generation) {
      await deps.backend.unregisterDevice(deviceId, logoutToken).catch(() => {});
      return { status: 'unavailable' };
    }
    await deps.storage.setDeviceId(deviceId);
    if (expectedGeneration !== generation) {
      if ((await deps.storage.getDeviceId()) === deviceId) await deps.storage.clearDeviceId();
      await deps.backend.unregisterDevice(deviceId, logoutToken).catch(() => {});
      return { status: 'unavailable' };
    }
    if (previousDeviceId && previousDeviceId !== deviceId) {
      await deps.backend.unregisterDevice(previousDeviceId).catch(() => {});
    }
    return { status: 'registered', deviceId };
  }

  function registerForDonor(): Promise<PushRegistrationState> {
    if (registration) return registration;
    const expectedGeneration = generation;
    const work = registerSession(expectedGeneration).finally(() => {
      if (registration === work) registration = null;
    });
    registration = work;
    return work;
  }

  async function registerSession(expectedGeneration: number): Promise<PushRegistrationState> {
    if (!deps.messaging.isSupported()) {
      return {
        status: 'unavailable',
        reason: 'Native push messaging is unavailable on this platform',
      };
    }
    try {
      await deps.messaging.ensureAndroidChannel();
      const granted = await deps.messaging.requestPermission();
      if (!granted) {
        return { status: 'permission_denied', reason: 'Notification permission not granted' };
      }
      const token = await deps.messaging.getFcmToken();
      if (!token) {
        return { status: 'unavailable', reason: 'FCM registration token unavailable' };
      }
      const result = await syncToken(token, expectedGeneration);
      if (expectedGeneration !== generation) return result;
      if (!stopRefreshListener) {
        stopRefreshListener = deps.messaging.onTokenRefresh((nextToken) => {
          void syncToken(nextToken, expectedGeneration).catch(() => {});
        });
      }
      return result;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Push registration failed';
      return { status: 'failed', reason };
    }
  }

  async function unregisterOnLogout(accessTokenOverride?: string | null): Promise<void> {
    generation++;
    logoutToken = accessTokenOverride;
    registration = null;
    if (stopRefreshListener) {
      stopRefreshListener();
      stopRefreshListener = null;
    }
    const deviceId = await deps.storage.getDeviceId();
    await deps.storage.clearDeviceId();
    if (!deviceId) return;
    try {
      await deps.backend.unregisterDevice(deviceId, accessTokenOverride);
    } catch {
      // Never block sign-out if network or server revocation fails.
    }
  }

  function startNotificationListeners(
    onNavigate: (target: PushTargetScreen, payload: PushNotificationPayload) => void,
  ): () => void {
    const expectedListener = ++listenerGeneration;
    tapHandler = onNavigate;
    if (!deps.messaging.isSupported()) {
      return () => {
        tapHandler = null;
      };
    }

    try {
      stopForegroundListener?.();
      stopForegroundListener = deps.messaging.onForegroundMessage((payload) => {
        void deps.messaging.presentLocalNotification(payload).catch(() => {});
      });

      stopOpenedListener?.();
      stopOpenedListener = deps.messaging.onNotificationOpened((payload) => {
        navigate(payload);
      });

      void deps.messaging
        .getInitialNotification()
        .then((payload) => {
          if (payload && expectedListener === listenerGeneration) navigate(payload);
        })
        .catch(() => {});
    } catch {
      stopForegroundListener?.();
      stopOpenedListener?.();
      stopForegroundListener = null;
      stopOpenedListener = null;
    }

    return () => {
      listenerGeneration++;
      tapHandler = null;
      stopForegroundListener?.();
      stopForegroundListener = null;
      stopOpenedListener?.();
      stopOpenedListener = null;
    };
  }

  return {
    registerForDonor,
    unregisterOnLogout,
    startNotificationListeners,
  };
}

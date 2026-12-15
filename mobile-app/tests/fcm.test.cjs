const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadManagerModule() {
  const file = path.resolve(__dirname, '../src/services/pushNotificationManager.ts');
  const source = fs.readFileSync(file, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, require, module: { exports } });
  return exports;
}

function createHarness({
  supported = true,
  granted = true,
  fcmToken = 'fcm_token_valid_1234567890123456',
} = {}) {
  let storedDeviceId = null;
  let refreshCb = null;
  let foregroundCb = null;
  let openedCb = null;
  let initialPayload = null;
  let channelCreated = 0;
  const registeredTokens = [];
  const unregisteredIds = [];
  const localNotifications = [];

  const { createPushNotificationManager } = loadManagerModule();
  const manager = createPushNotificationManager({
    messaging: {
      isSupported: () => supported,
      ensureAndroidChannel: async () => {
        channelCreated += 1;
      },
      requestPermission: async () => granted,
      getFcmToken: async () => fcmToken,
      onTokenRefresh: (cb) => {
        refreshCb = cb;
        return () => {
          refreshCb = null;
        };
      },
      onForegroundMessage: (cb) => {
        foregroundCb = cb;
        return () => {
          foregroundCb = null;
        };
      },
      onNotificationOpened: (cb) => {
        openedCb = cb;
        return () => {
          openedCb = null;
        };
      },
      getInitialNotification: async () => initialPayload,
      presentLocalNotification: async (payload) => {
        localNotifications.push(payload);
      },
    },
    storage: {
      getDeviceId: async () => storedDeviceId,
      setDeviceId: async (id) => {
        storedDeviceId = id;
      },
      clearDeviceId: async () => {
        storedDeviceId = null;
      },
    },
    backend: {
      registerDevice: async (token) => {
        registeredTokens.push(token);
        return { device: { id: `dev-${registeredTokens.length}` } };
      },
      unregisterDevice: async (id) => {
        unregisteredIds.push(id);
      },
    },
  });

  return {
    manager,
    getState: () => ({
      storedDeviceId,
      channelCreated,
      registeredTokens,
      unregisteredIds,
      localNotifications,
    }),
    emitRefresh: (token) => refreshCb && refreshCb(token),
    emitForeground: (payload) => foregroundCb && foregroundCb(payload),
    emitOpened: (payload) => openedCb && openedCb(payload),
    setInitial: (payload) => {
      initialPayload = payload;
    },
  };
}

test('registers an adapter-supplied FCM token, configures channel, handles token refresh, and unregisters on logout', async () => {
  const h = createHarness();
  const res = await h.manager.registerForDonor();
  assert.equal(res.status, 'registered');
  assert.equal(res.deviceId, 'dev-1');
  assert.equal(h.getState().channelCreated, 1);
  assert.deepEqual(h.getState().registeredTokens, ['fcm_token_valid_1234567890123456']);

  h.emitRefresh('fcm_token_refreshed_98765432109876');
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(h.getState().registeredTokens, [
    'fcm_token_valid_1234567890123456',
    'fcm_token_refreshed_98765432109876',
  ]);
  assert.equal(h.getState().storedDeviceId, 'dev-2');

  await h.manager.unregisterOnLogout('access-token-123');
  assert.deepEqual(h.getState().unregisteredIds, ['dev-1', 'dev-2']);
  assert.equal(h.getState().storedDeviceId, null);
});

test('handles permission denial gracefully without registering device', async () => {
  const h = createHarness({ granted: false });
  const res = await h.manager.registerForDonor();
  assert.equal(res.status, 'permission_denied');
  assert.deepEqual(h.getState().registeredTokens, []);
});

test('handles unsupported platform (web preview) gracefully', async () => {
  const h = createHarness({ supported: false });
  const res = await h.manager.registerForDonor();
  assert.equal(res.status, 'unavailable');
});

test('routes foreground display and tap navigation for notifications and blood requests', async () => {
  const h = createHarness();
  const navigated = [];
  h.setInitial({ notificationId: '42' });
  const stop = h.manager.startNotificationListeners((target, payload) => {
    navigated.push({ target, payload });
  });
  await new Promise((r) => setTimeout(r, 10));

  assert.deepEqual(navigated[0], { target: 'Notifications', payload: { notificationId: '42' } });

  h.emitForeground({ notificationId: '43' });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(h.getState().localNotifications, [{ notificationId: '43' }]);

  h.emitOpened({ notificationId: '44', requestId: '99' });
  assert.deepEqual(navigated[1], {
    target: 'Requests',
    payload: { notificationId: '44', requestId: '99' },
  });
  stop();
});

test('late token registration after logout is removed and cannot restore device storage', async () => {
  const { createPushNotificationManager } = loadManagerModule();
  let finishRegistration;
  const blocked = new Promise((resolve) => {
    finishRegistration = resolve;
  });
  let entered;
  const started = new Promise((resolve) => {
    entered = resolve;
  });
  let stored = null;
  const removed = [];
  const manager = createPushNotificationManager({
    messaging: {
      isSupported: () => true,
      ensureAndroidChannel: async () => {},
      requestPermission: async () => true,
      getFcmToken: async () => 'synthetic-registration-token-123',
      onTokenRefresh: () => () => {},
    },
    storage: {
      getDeviceId: async () => stored,
      setDeviceId: async (id) => {
        stored = id;
      },
      clearDeviceId: async () => {
        stored = null;
      },
    },
    backend: {
      registerDevice: async () => {
        entered();
        await blocked;
        return { device: { id: 'late-device' } };
      },
      unregisterDevice: async (id, token) => {
        removed.push({ id, token });
      },
    },
  });
  const registering = manager.registerForDonor();
  await started;
  await manager.unregisterOnLogout('old-session');
  finishRegistration();
  assert.equal((await registering).status, 'unavailable');
  assert.equal(stored, null);
  assert.deepEqual(removed, [{ id: 'late-device', token: 'old-session' }]);
});
test('missing native Firebase initialization does not crash listener setup', () => {
  const { createPushNotificationManager } = loadManagerModule();
  const manager = createPushNotificationManager({
    messaging: {
      isSupported: () => true,
      onForegroundMessage: () => {
        throw new Error('Firebase unavailable');
      },
    },
    storage: {},
    backend: {},
  });
  assert.doesNotThrow(() => manager.startNotificationListeners(() => {})());
});

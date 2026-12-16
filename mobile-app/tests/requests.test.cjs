const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

function compile(relPath) {
  const source = fs.readFileSync(path.resolve(__dirname, '..', relPath), 'utf8');
  return ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
    },
  }).outputText;
}

function loadI18n() {
  const tr = {};
  vm.runInNewContext(compile('src/i18n/translations.ts'), { exports: tr });
  const lang = {
    language: 'en',
    isSinhala: false,
    setLanguage: () => {},
    toggleLanguage: () => {},
    t: (k, p) => tr.translate('en', k, p),
    td: (v) => tr.translateDynamic('en', v),
    tDistrict: (d) => tr.translateDistrict('en', d),
  };
  return {
    useLanguage: () => lang,
    translate: tr.translate,
    translateDynamic: tr.translateDynamic,
    translateDistrict: tr.translateDistrict,
  };
}

function loadService(client) {
  const exports = {};
  vm.runInNewContext(compile('src/requests/services/requestsService.ts'), {
    exports,
    require: (name) => {
      assert.equal(name, '../../services/api');
      return { api: client };
    },
    Error,
  });
  return exports;
}

function loadHook({
  activity,
  requestsService,
  alertCalls = [],
  openedUrls = [],
  openUrlError = null,
  granted = true,
  accuracy = 10,
  age = 0,
}) {
  let cursor = 0;
  const states = [];
  const react = {
    ...React,
    useState(initial) {
      const idx = cursor++;
      if (!(idx in states)) states[idx] = typeof initial === 'function' ? initial() : initial;
      return [
        states[idx],
        (val) => {
          states[idx] = typeof val === 'function' ? val(states[idx]) : val;
        },
      ];
    },
  };

  const exports = {};
  vm.runInNewContext(compile('src/requests/hooks/useBloodRequests.ts'), {
    exports,
    Error,
    require: function load(name) {
      if (name === 'react')
        return { ...react, useRef: (current) => ({ current }), useEffect: () => {} };
      if (name === './useDirections') {
        const hooks = {};
        vm.runInNewContext(compile('src/requests/hooks/useDirections.ts'), {
          exports: hooks,
          require: load,
          setTimeout,
          clearTimeout,
        });
        return hooks;
      }
      if (name === 'expo-location')
        return {
          Accuracy: { High: 4 },
          requestForegroundPermissionsAsync: async () => ({ granted }),
          getCurrentPositionAsync: async () => ({
            coords: { latitude: 6.72, longitude: 80.41, accuracy },
            timestamp: Date.now() - age,
          }),
        };
      if (name === '../../context/DonorActivityContext')
        return { useDonorActivity: () => activity };
      if (name === 'react-native') {
        return {
          Platform: { OS: 'android' },
          Alert: { alert: (...args) => alertCalls.push(args) },
          Linking: {
            openURL: async (url) => {
              if (openUrlError) throw openUrlError;
              openedUrls.push(url);
            },
          },
        };
      }
      if (name === '../utils/requestProgress') return progress;
      if (name === '../utils/directions') {
        const dirExports = {};
        vm.runInNewContext(compile('src/requests/utils/directions.ts'), {
          exports: dirExports,
          require,
        });
        return dirExports;
      }
      if (name === '../services/requestsService') return requestsService;
      if (name === '../../i18n' || name.endsWith('/i18n')) return loadI18n();
      throw new Error('Unexpected hook import: ' + name);
    },
  });

  return () => {
    cursor = 0;
    return exports.useBloodRequests('alerts');
  };
}

function loadRequestsScreen(hookResult) {
  const exports = {};
  const rnStub = new Proxy(
    {
      StyleSheet: { create: (s) => s },
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return String(prop);
      },
    },
  );
  const tokensExports = {};
  vm.runInNewContext(compile('src/theme/tokens.ts'), { exports: tokensExports, require });

  vm.runInNewContext(compile('src/requests/screens/RequestsScreen.tsx'), {
    exports,
    require: (name) => {
      if (name === 'react') return React;
      if (name === 'react-native') return rnStub;
      if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
      if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
      if (name === '@expo/vector-icons') return { Ionicons: 'Ionicons' };
      if (name === '../../theme/tokens') return tokensExports;
      if (name === '../../components/DonorBottomNav')
        return { __esModule: true, default: 'DonorBottomNav' };
      if (name === '../components') {
        return new Proxy({}, { get: (_t, prop) => String(prop) });
      }
      if (name === '../hooks/useBloodRequests') return { useBloodRequests: () => hookResult };
      if (name === '../../i18n' || name.endsWith('/i18n')) return loadI18n();
      throw new Error('Unexpected screen import: ' + name);
    },
  });
  return exports.RequestsScreen;
}

function findElements(node, predicate, out = []) {
  if (!React.isValidElement(node)) return out;
  if (predicate(node)) out.push(node);
  React.Children.toArray(node.props?.children).forEach((child) =>
    findElements(child, predicate, out),
  );
  return out;
}

test('fetchRequestsData returns authenticated response including empty feed and rejects malformed payload', async () => {
  const empty = {
    donorInitials: 'QA',
    unreadAlertsCount: 0,
    activeCount: 0,
    alerts: [],
    activeMission: null,
  };
  const client = loadService({
    authGet: async (route) => {
      assert.equal(route, '/requests/me');
      return { data: empty };
    },
  });
  assert.deepEqual(await client.fetchRequestsData(), empty);

  const malformed = loadService({ authGet: async () => ({ data: { alerts: null } }) });
  await assert.rejects(malformed.fetchRequestsData(), /could not load blood requests/i);
});

test('failed and unauthorized request reads propagate without substituting sample missions', async () => {
  const netFail = loadService({
    authGet: async () => {
      throw new Error('Connection unavailable');
    },
  });
  await assert.rejects(netFail.fetchRequestsData(), /Connection unavailable/);

  const unauth = loadService({
    authGet: async () => {
      throw Object.assign(new Error('Unauthorized'), { status: 401 });
    },
  });
  await assert.rejects(unauth.fetchRequestsData(), /Unauthorized/);
});

test('request acceptance, decline, coordinator notify, and mission cancel use authenticated writes', async () => {
  const calls = [];
  const client = loadService({
    authPost: async (route, body) => {
      calls.push({ route, body });
      return { data: { success: true, message: 'ok' } };
    },
  });

  await client.respondToAlertRequest('42', 'accepted');
  await client.respondToAlertRequest('43', 'declined');
  await client.notifyMissionCoordinator('42', 'Arriving soon');
  await client.cancelMission('42');

  assert.equal(
    JSON.stringify(calls),
    JSON.stringify([
      { route: '/requests/42/respond', body: { status: 'accepted' } },
      { route: '/requests/43/respond', body: { status: 'declined' } },
      { route: '/requests/mission/42/notify', body: { reason: 'Arriving soon' } },
      { route: '/requests/mission/42/cancel', body: {} },
    ]),
  );
});

test('useBloodRequests blocks ineligible acceptance without calling API and surfaces server errors', async () => {
  let writes = 0;
  let reloads = 0;
  const alertCalls = [];
  const useHook = loadHook({
    activity: {
      data: {
        donorInitials: 'QA',
        unreadAlertsCount: 1,
        activeCount: 0,
        alerts: [],
        activeMission: null,
      },
      loading: false,
      error: null,
      refresh: async () => {
        reloads += 1;
      },
    },
    requestsService: {
      respondToAlertRequest: async () => {
        writes += 1;
        throw new Error('Session expired');
      },
      notifyMissionCoordinator: async () => ({ success: true }),
    },
    alertCalls,
  });

  let hook = useHook();
  await hook.handleRespondToRequest({
    id: '10',
    hospitalName: 'National Hospital',
    bloodGroup: 'O+',
    canAccept: false,
    acceptanceBlockedReason: 'Recorded interval not passed',
  });
  hook = useHook();
  assert.equal(writes, 0);
  assert.equal(hook.responseError, 'Recorded interval not passed');

  // Eligible request triggers API write and propagates API failure cleanly
  await hook.handleRespondToRequest({
    id: '11',
    hospitalName: 'Kandy General',
    bloodGroup: 'O+',
    canAccept: true,
  });
  hook = useHook();
  assert.equal(writes, 1);
  assert.equal(reloads, 0);
  assert.equal(hook.responseError, 'Session expired');
});

test('useBloodRequests handles successful response, directions URLs, and coordinator notifications', async () => {
  let reloads = 0;
  const openedUrls = [];
  const alertCalls = [];
  const useHook = loadHook({
    activity: {
      data: {
        donorInitials: 'QA',
        unreadAlertsCount: 1,
        activeCount: 1,
        alerts: [
          { id: '11', hospitalName: 'Colombo Blood Bank', bloodGroup: 'O+', canAccept: true },
        ],
        activeMission: {
          id: '11',
          hospitalName: 'Colombo Blood Bank',
          location: { latitude: 6.9027, longitude: 79.8612 },
          coordinatorPhone: '+94112691111',
        },
      },
      loading: false,
      error: null,
      refresh: async () => {
        reloads += 1;
      },
    },
    requestsService: {
      respondToAlertRequest: async () => ({ success: true }),
      notifyMissionCoordinator: async () => ({ success: true }),
    },
    openedUrls,
    alertCalls,
  });

  let hook = useHook();
  await hook.handleRespondToRequest({
    id: '11',
    hospitalName: 'Colombo Blood Bank',
    bloodGroup: 'O+',
    canAccept: true,
  });
  hook = useHook();
  assert.equal(reloads, 1);
  assert.equal(hook.activeTab, 'active');
  assert.equal(alertCalls[0][0], 'Mission Initiated');

  await hook.handleOpenDirections();
  assert.equal(new URL(openedUrls[0]).searchParams.get('origin'), '6.72,80.41');
  assert.equal(openedUrls.length, 1);
  assert.match(openedUrls[0], /6\.9027.*79\.8612/);

  await hook.handleSendCoordinatorNotification('Traffic delay');
  assert.equal(alertCalls[1][0], 'Notification Sent');
});

test('directions never launch from a denied, approximate or stale position', async () => {
  for (const options of [{ granted: false }, { accuracy: 5000 }, { age: 60000 }]) {
    const openedUrls = [];
    const render = loadHook({
      ...options,
      openedUrls,
      activity: {
        data: {
          activeMission: { location: { latitude: 6.9027, longitude: 79.8612 } },
        },
      },
    });
    render().setActiveTab('active');
    await render().handleOpenDirections();
    assert.equal(openedUrls.length, 0);
    assert.match(render().directionsError, /precise location/);
  }
});

test('RequestsScreen renders loading, error, empty, and alert card states accurately', () => {
  const baseHook = {
    activeTab: 'alerts',
    setActiveTab: () => {},
    data: null,
    loading: true,
    error: null,
    refreshing: false,
    refresh: () => {},
    selectedRequest: null,
    responseError: null,
    responding: false,
    directionsError: null,
    isDetailModalOpen: false,
    isCoordinatorModalOpen: false,
    setIsCoordinatorModalOpen: () => {},
    handleOpenDetails: () => {},
    handleCloseDetails: () => {},
    handleRespondToRequest: () => {},
    handleOpenDirections: () => {},
    handleCallCoordinator: () => {},
    handleSendCoordinatorNotification: () => {},
  };

  const ScreenLoading = loadRequestsScreen(baseHook);
  const loadingTree = ScreenLoading({});
  assert.equal(findElements(loadingTree, (el) => el.type === 'ActivityIndicator').length, 1);

  const ScreenError = loadRequestsScreen({ ...baseHook, loading: false, error: 'Network error' });
  const errorTree = ScreenError({});
  assert.equal(
    findElements(errorTree, (el) => el.type === 'Text' && el.props.children === 'Network error')
      .length,
    1,
  );

  const ScreenPopulated = loadRequestsScreen({
    ...baseHook,
    loading: false,
    data: {
      donorInitials: 'TD',
      unreadAlertsCount: 1,
      activeCount: 0,
      alerts: [
        {
          id: '9',
          hospitalName: 'Ratnapura Teaching Hospital',
          bloodGroup: 'O+',
          priority: 'Emergency',
        },
      ],
      activeMission: null,
    },
  });
  const popTree = ScreenPopulated({});
  const cards = findElements(popTree, (el) => el.type === 'AlertRequestCard');
  assert.equal(cards.length, 1);
  assert.equal(cards[0].props.item.hospitalName, 'Ratnapura Teaching Hospital');
});

const progress = {};
vm.runInNewContext(compile('src/requests/utils/requestProgress.ts'), { exports: progress });
test('progress counts collected units only and handles malformed reports', () => {
  const { requestProgress, unavailableReason } = progress;
  assert.equal(requestProgress(5, 2).percent, 40);
  assert.equal(requestProgress(5, 2).remaining, 3);
  assert.equal(requestProgress(5, 0).percent, 0);
  assert.equal(requestProgress(5, 9).percent, 100);
  assert.equal(requestProgress(5, 9).remaining, 0);
  for (const pair of [
    [0, 1],
    [5, undefined],
    [3, -1],
    [NaN, 2],
    [3, 1.2],
  ])
    assert.equal(requestProgress(...pair), null);
  assert.equal(unavailableReason({ unitsNeeded: 5, acceptedDonors: 5, collectedUnits: 0 }), null);
  assert.ok(unavailableReason({ unitsNeeded: 5, collectedUnits: 5 }));
  for (const status of ['Closed', 'Cancelled', 'Expired', 'Fulfilled'])
    assert.ok(unavailableReason({ status }));
  assert.ok(unavailableReason({ expiresAt: '2020-01-01T00:00:00Z' }));
});

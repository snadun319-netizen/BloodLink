const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};

async function harness(logout) {
  const slots = [], effects = [], tokens = new Map();
  let index = 0, mounted = false, config, profileRead;
  const react = {
    createContext: () => ({ Provider: 'provider' }),
    createElement: (type, props) => ({ type, props }),
    useState: initial => {
      const slot = index++;
      if (!(slot in slots)) slots[slot] = initial;
      return [slots[slot], value => { slots[slot] = value; }];
    },
    useRef: initial => {
      const slot = index++;
      return slots[slot] ??= { current: initial };
    },
    useCallback: callback => callback,
    useEffect: callback => { if (!mounted) effects.push(callback); },
  };
  const user = { id: 1, fullName: 'Synthetic Donor', role: 'donor' };
  const auth = {
    loginWithEmail: async () => ({ user, accessToken: 'access', refreshToken: 'refresh' }),
    getMe: () => profileRead ? profileRead.promise : Promise.resolve(user),
    logout,
    ApiClientError: class extends Error {},
  };
  const exports = {};
  const source = fs.readFileSync(path.resolve(__dirname, '../src/context/AuthContext.tsx'), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022,
  } }).outputText, {
    exports,
    localStorage: { getItem: key => tokens.get(key) ?? null, setItem: (key, value) => tokens.set(key, value), removeItem: key => tokens.delete(key) },
    require: name => {
      if (name === 'react') return { ...react, default: react };
      if (name === 'react-native') return { Platform: { OS: 'web' } };
      if (name === 'expo-secure-store') return {};
      if (name === '../services/api') return { configureApiClient: value => { config = value; } };
      if (name === '../services/authService') return auth;
      if (name === '../services/pushNotifications') return { registerPushDeviceForDonor: async () => ({ status: 'unavailable' }), unregisterPushDeviceOnLogout: async () => {} };
      throw new Error('Unexpected import: ' + name);
    },
  });
  const render = () => { index = 0; return exports.AuthProvider({ children: null }).props.value; };
  render(); mounted = true; effects.forEach(effect => effect());
  await render().signInWithEmail('qa@example.test', 'synthetic-password');
  return { render, tokens, config, deferProfile: () => { profileRead = deferred(); return profileRead; } };
}

for (const mode of ['success', 'failed', 'stalled']) {
  test(`sign-out clears authentication and both stored tokens with a ${mode} server`, async () => {
    let calls = 0;
    const session = await harness(async token => {
      calls++; assert.equal(token, 'refresh');
      if (mode === 'failed') throw new Error('Offline');
      if (mode === 'stalled') await new Promise(() => {});
    });
    assert.equal(session.render().isAuthenticated, true);
    await session.render().signOut();
    assert.equal(session.render().isAuthenticated, false);
    assert.equal(session.tokens.size, 0);
    assert.equal(calls, 1);
  });
}

test('a late profile response or token refresh cannot restore the signed-out session', async () => {
  const session = await harness(async () => {});
  const read = session.deferProfile();
  const refresh = session.render().refreshUser();
  await session.render().signOut();
  read.resolve({ id: 1, fullName: 'Old session' });
  await refresh;
  await session.config.onTokenRefreshed('late-access', 'late-refresh');
  assert.equal(session.render().isAuthenticated, false);
  assert.equal(session.tokens.size, 0);
});

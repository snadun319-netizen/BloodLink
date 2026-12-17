import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { afterEach } from 'node:test';
import ts from 'typescript';

// Exercise the real client without Vite, browser storage or a running API.
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } }).outputText).toString('base64');
const source = file => fs.readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
const { Api } = await import(moduleUrl(source('api.ts').replace('import.meta.env.VITE_API_URL', "'http://bloodlink.test/api'")));
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
const json = (body, status = 200) => Response.json(body, { status });
const tokens = { accessToken: 'old-access', refreshToken: 'old-refresh', user: { id: 1, email: 'admin@example.com', role: 'admin' } };
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test('admin email/password login authenticates API requests and logout revokes the session', async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(url);
    if (url.endsWith('/auth/login')) {
      assert.equal(options.method, 'POST');
      assert.deepEqual(JSON.parse(options.body), { email: 'admin@example.com', password: 'CorrectPassword123!' });
      return json(tokens);
    }
    if (url.endsWith('/auth/logout')) {
      assert.deepEqual(JSON.parse(options.body), { refreshToken: 'old-refresh' });
      return json({});
    }
    assert.equal(options.headers.Authorization, 'Bearer old-access');
    return json({ organizations: [] });
  };
  const api = await Api.login('admin@example.com', 'CorrectPassword123!', () => assert.fail('Session should stay active'));
  assert.equal(api.email, 'admin@example.com');
  assert.deepEqual(await api.request('/admin/organizations'), { organizations: [] });
  await api.logout();
  await assert.rejects(api.request('/admin/organizations'), /Session has ended/);
  assert.equal(calls.length, 3);
});

test('invalid credentials and backend outages cannot create a session', async () => {
  globalThis.fetch = async () => json({ error: 'Invalid credentials' }, 401);
  await assert.rejects(Api.login('admin@example.com', 'WrongPassword123!', () => {}), /email or password is incorrect/);
  globalThis.fetch = async () => { throw new TypeError('Network unavailable'); };
  await assert.rejects(Api.login('admin@example.com', 'CorrectPassword123!', () => {}), /could not connect to BloodLink/);
});

test('dashboard reads recover from a dropped connection and a temporary server outage', async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1) throw new TypeError('Connection reset');
    if (calls.length === 2) return new Response('Backend restarting', { status: 503 });
    return json({ organizations: [] });
  };
  const api = new Api('admin@example.com', () => assert.fail('Session should stay active'), tokens);
  assert.deepEqual(await api.request('/admin/organizations'), { organizations: [] });
  assert.equal(calls.length, 3);
  assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer old-access'));
  assert.ok(calls.every(call => call.options.signal instanceof AbortSignal));
});

test('persistent dashboard outages stop after three attempts and preserve the session', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new TypeError('Offline'); };
  const api = new Api('admin@example.com', () => assert.fail('Outage must not sign out'), tokens);
  await assert.rejects(api.request('/admin/organizations'), /could not connect to BloodLink/);
  assert.equal(calls, 3);
  globalThis.fetch = async () => json({ organizations: [] });
  assert.deepEqual(await api.request('/admin/organizations'), { organizations: [] });
});

test('login, token rotation and writes are never replayed on network or server failures', async () => {
  for (const failure of ['network', 'server']) {
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      if (failure === 'network') throw new TypeError('Connection reset');
      return json({ error: 'Maintenance' }, 503);
    };
    await assert.rejects(Api.login('admin@example.com', 'password', () => {}));
    assert.equal(calls, 1);
    const api = new Api('admin@example.com', () => assert.fail('Session should stay active'), tokens);
    await assert.rejects(api.request('/admin/organizations', 'POST', { name: 'Example bank' }));
    assert.equal(calls, 2);
    globalThis.fetch = async url => {
      calls++;
      if (url.endsWith('/auth/refresh')) {
        if (failure === 'network') throw new TypeError('Connection reset');
        return json({ error: 'Maintenance' }, 503);
      }
      return json({ error: 'Expired' }, 401);
    };
    await assert.rejects(api.request('/admin/organizations'));
    assert.equal(calls, 4);
  }
});

test('permission and rate-limit failures are returned without retrying', async () => {
  for (const status of [403, 429]) {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return json({ error: 'Rejected' }, status); };
    const api = new Api('admin@example.com', () => {}, tokens);
    await assert.rejects(api.request('/admin/organizations'), /Rejected/);
    assert.equal(calls, 1);
  }
});

test('donor login is rejected and the issued session is logged out', async () => {
  let logout = false;
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/auth/login')) return json({ ...tokens, user: { ...tokens.user, role: 'donor' } });
    assert.ok(url.endsWith('/auth/logout')); assert.equal(JSON.parse(options.body).refreshToken, 'old-refresh'); logout = true; return json({});
  };
  await assert.rejects(Api.login('donor@example.com', 'password', () => {}), /mobile app/);
  assert.equal(logout, true);
});

test('institution login preserves role and temporary-password requirement for workspace routing', async () => {
  for (const role of ['bloodbank_staff', 'hospital_staff']) {
    globalThis.fetch = async () => json({ ...tokens, user: { ...tokens.user, role, mustChangePassword: true } });
    const api = await Api.login('bank@example.com', 'password', () => {});
    assert.equal(api.role, role); assert.equal(api.mustChangePassword, true);
  }
});

test('parallel requests and late 401 responses share one token refresh', async () => {
  let refreshes = 0;
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/auth/refresh')) { refreshes++; assert.equal(JSON.parse(options.body).refreshToken, 'old-refresh'); await delay(10); return json({ accessToken: 'new-access', refreshToken: 'new-refresh' }); }
    if (options.headers.Authorization === 'Bearer old-access') { await delay(url.endsWith('/late') ? 40 : 0); return json({ error: 'Expired' }, 401); }
    assert.equal(options.headers.Authorization, 'Bearer new-access'); return json({ ok: true });
  };
  const api = new Api('admin@example.com', () => assert.fail('Session should stay active'), tokens);
  const responses = await Promise.all(['/one', '/two', '/late'].map(path => api.request(path)));
  assert.equal(refreshes, 1); assert.ok(responses.every(response => response.ok));
});

test('temporary refresh outage preserves the session for retry', async () => {
  let refreshes = 0;
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/auth/refresh')) { refreshes++; return refreshes === 1 ? json({ error: 'Maintenance' }, 503) : json({ accessToken: 'new-access', refreshToken: 'new-refresh' }); }
    return options.headers.Authorization === 'Bearer old-access' ? json({ error: 'Expired' }, 401) : json({ ok: true });
  };
  const api = new Api('admin@example.com', () => assert.fail('Outage must not sign out'), tokens);
  await assert.rejects(api.request('/first'), /temporarily unavailable/);
  assert.deepEqual(await api.request('/retry'), { ok: true });
});

test('malformed refresh response cannot replace session tokens', async () => {
  let refreshes = 0;
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/auth/refresh')) { refreshes++; assert.equal(JSON.parse(options.body).refreshToken, 'old-refresh'); return json(refreshes === 1 ? {} : { accessToken: 'new-access', refreshToken: 'new-refresh' }); }
    return options.headers.Authorization === 'Bearer old-access' ? json({ error: 'Expired' }, 401) : json({ ok: true });
  };
  const api = new Api('admin@example.com', () => assert.fail('Malformed response must not sign out'), tokens);
  await assert.rejects(api.request('/first'), /could not renew your session/);
  assert.deepEqual(await api.request('/retry'), { ok: true });
});

test('rejected refresh ends the session', async () => {
  let expired = 0;
  globalThis.fetch = async () => json({ error: 'Invalid session' }, 401);
  const api = new Api('admin@example.com', () => { expired++; }, tokens);
  await assert.rejects(api.request('/private'), /session has expired/);
  await assert.rejects(api.request('/private'), /Session has ended/);
  assert.equal(expired, 1);
});

test('server and gateway failures show plain-language messages without technical details', async () => {
  const api = new Api('admin@example.com', () => assert.fail('Service outage must not sign out'), tokens);
  for (const status of [500, 502, 503, 504]) {
    globalThis.fetch = async () => json({ error: 'SQLSTATE 08006: connection failed' }, status);
    await assert.rejects(api.request('/admin/blood-requests'), error => {
      assert.equal(error.status, status, 'HTTP status remains available internally');
      assert.match(error.message, /temporarily unavailable|taking longer than expected/);
      assert.doesNotMatch(error.message, /\b[45]\d{2}\b|SQLSTATE|server error|gateway|backend/i);
      return true;
    });
  }
  globalThis.fetch = async () => new Response('<h1>502 Bad Gateway</h1>', { status: 502 });
  await assert.rejects(api.request('/institution/donors'), /temporarily unavailable/);
});

test('missing or technical client error messages get actionable fallbacks', async () => {
  const api = new Api('admin@example.com', () => {}, tokens);
  for (const [status, body, expected] of [
    [400, { error: 'Invalid JSON' }, /Check the information/],
    [400, { error: 'HTTP 400 Bad Request' }, /Check the information/],
    [403, {}, /permission/],
    [404, { error: 'Endpoint not found' }, /Refresh the page/],
    [409, { error: 'Concurrent update; retry the operation' }, /changed by someone else/],
    [413, {}, /smaller file/],
    [429, { error: { message: 'Internal detail' } }, /wait a few minutes/],
  ]) {
    globalThis.fetch = async () => json(body, status);
    await assert.rejects(api.request('/test'), error => {
      assert.match(error.message, expected);
      assert.doesNotMatch(error.message, /\b[45]\d{2}\b|\[object Object\]/);
      return true;
    });
  }
});

test('specific district restrictions and approval feedback remain visible', async () => {
  const api = new Api('admin@example.com', () => {}, tokens);
  const message = 'Donor suspension is limited to donors registered in your district';
  globalThis.fetch = async () => json({ error: message }, 403);
  await assert.rejects(api.request('/institution/donors/12/status', 'PATCH', { status: 'suspended', reason: 'Review' }), { message });
});

test('uncertain writes advise checking the saved state and are never replayed', async () => {
  const api = new Api('admin@example.com', () => {}, tokens);
  for (const outage of ['network', 'gateway']) {
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      if (outage === 'network') throw new TypeError('Failed to fetch');
      return new Response('Bad Gateway', { status: 502 });
    };
    await assert.rejects(api.request('/institution/donors/12/status', 'PATCH', { status: 'suspended', reason: 'Review' }), /Refresh the page to check before trying again/);
    assert.equal(calls, 1);
  }
});

test('malformed sign-in data and document connection failures do not expose browser errors', async () => {
  globalThis.fetch = async () => json({});
  await assert.rejects(Api.login('admin@example.com', 'password', () => {}), /could not complete sign-in/);
  globalThis.fetch = async () => new Response('Bad Gateway', { status: 502 });
  await assert.rejects(Api.login('admin@example.com', 'password', () => {}), /Sign-in is temporarily unavailable/);
  globalThis.fetch = async url => {
    if (url.endsWith('/auth/me')) return json({});
    throw new TypeError('Failed to fetch');
  };
  const api = new Api('admin@example.com', () => {}, tokens);
  await assert.rejects(api.downloadDocument('/api/documents/00000000-0000-0000-0000-000000000000'), /could not connect to BloodLink/);
});

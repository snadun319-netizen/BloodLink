const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, context) {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/' + file), 'utf8');
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, ...context });
  return exports;
}
const profile = () => ({ id: '1', fullName: 'Original Donor', phone: '+94771234567', district: 'Ratnapura',
  bloodGroup: 'O+', donorSince: '2025-01-01', isAvailable: true, totalDonations: 4,
  lastDonationDate: '2026-01-01', lastDonationPlace: 'District Blood Bank', bloodGroupVerification: 'approved',
  verifiedBy: 'BloodLink administrator', nicNumber: 'test-nic', nicVerified: false,
  document: { id: '4', fileName: 'verification.pdf', status: 'approved', sizeBytes: 123, uploadedAt: '2025-01-01' } });

function service(fetch) {
  const client = load('services/api.ts', { fetch, process: { env: { EXPO_PUBLIC_API_URL: 'http://bloodlink.test/api' } }, __DEV__: true,
    require: name => name === 'react-native' ? { Platform: { OS: 'web' } } : { default: {} } });
  client.configureApiClient({ getAccessToken: async () => 'donor-access', getRefreshToken: async () => null,
    onTokenRefreshed: async () => {}, onAuthFailed: () => {} });
  return load('profile/services/profileService.ts', { require: name => {
    assert.equal(name, '../../services/api'); return client;
  }, setTimeout });
}
const response = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });

test('profile loading retains real district, verification, document and donation data', async () => {
  const saved = profile();
  const client = service(async (url, options) => {
    assert.equal(url, 'http://bloodlink.test/api/donors/me'); assert.equal(options.method, 'GET');
    assert.equal(options.headers.Authorization, 'Bearer donor-access'); return response(saved);
  });
  assert.deepEqual(await client.fetchMyProfile(), saved);
});

test('name changes use authenticated PATCH and remain visible on a fresh profile load', async () => {
  let saved = profile(); const writes = [];
  const client = service(async (url, options) => {
    assert.equal(url, 'http://bloodlink.test/api/donors/me');
    assert.equal(options.headers.Authorization, 'Bearer donor-access');
    if (options.method === 'PATCH') { const changes = JSON.parse(options.body); writes.push(changes); saved = { ...saved, ...changes, fullName: changes.fullName.trim() }; }
    return response({ ...saved });
  });
  const result = await client.updateMyProfile({ fullName: 'Updated Donor' });
  assert.deepEqual(writes, [{ fullName: 'Updated Donor' }]);
  assert.equal(result.fullName, 'Updated Donor'); assert.equal(result.district, 'Ratnapura');
  assert.equal(result.document.fileName, 'verification.pdf'); assert.equal(result.totalDonations, 4);
  assert.equal((await client.fetchMyProfile()).fullName, 'Updated Donor');
});

test('save failures are rejected instead of reporting an unsaved name as successful', async () => {
  let calls = 0;
  const client = service(async () => { calls++; return response({ error: 'Please check your full name.' }, 400); });
  await assert.rejects(client.updateMyProfile({ fullName: '' }), error => error.status === 400 && error.message === 'Please check your full name.');
  assert.equal(calls, 1);
});

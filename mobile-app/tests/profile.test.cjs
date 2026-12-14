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

function homeSearch() {
  const location = load('location/homeLocation.ts', {});
  return load('location/searchHomeAddress.ts', { require: () => location }).searchHomeAddress;
}
const homeResult = { place_id: 'synthetic-home', formatted_address: 'TEST ONLY village',
  geometry: { location: { lat: () => 6.68, lng: () => 80.4 } } };

test('home search sends the typed village address to Places without duplicating the district', async () => {
  const query = 'Galgomuwa, karangoda, rathnapura';
  const found = await homeSearch()({ importLibrary: async name => {
    assert.equal(name, 'places');
    return { Place: { searchByText: async request => {
      assert.equal(request.textQuery, query);
      assert.equal(request.region, 'LK');
      return { places: [{ id: 'synthetic-home', formattedAddress: homeResult.formatted_address, location: homeResult.geometry.location }] };
    } } };
  } }, query);
  assert.equal(found[0].place_id, 'synthetic-home');
});

for (const mode of ['empty', 'error', 'outside-country']) {
  test(`home search falls back to geocoding when Places returns ${mode}`, async () => {
    let geocoded = false;
    const found = await homeSearch()({ importLibrary: async name => name === 'places' ? {
      Place: { searchByText: async () => {
        if (mode === 'error') throw new Error('Unavailable');
        return { places: mode === 'empty' ? [] : [{ id: 'outside', location: { lat: () => 40, lng: () => -70 } }] };
      } },
    } : { Geocoder: class { async geocode(request) {
      geocoded = true; assert.equal(request.componentRestrictions.country, 'LK');
      return { results: [homeResult] };
    } } } }, 'TEST ONLY village');
    assert.equal(geocoded, true);
    assert.equal(found[0].place_id, 'synthetic-home');
  });
}

test('home search distinguishes no matches from both services being unavailable', async () => {
  const search = homeSearch();
  assert.equal((await search({ importLibrary: async () => ({ Place: { searchByText: async () => ({ places: [] }) },
    Geocoder: class { async geocode() { return { results: [] }; } } }) }, 'TEST ONLY village')).length, 0);
  await assert.rejects(search({ importLibrary: async () => { throw new Error('Unavailable'); } }, 'TEST ONLY village'), /unavailable/);
});

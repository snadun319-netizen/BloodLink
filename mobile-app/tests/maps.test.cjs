const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(require('node:path').resolve(__dirname, '../src/banks/maps/mapModel.ts'), 'utf8');
const context = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
const { mappableBanks, banksRegion, SRI_LANKA_REGION } = context.exports;

test('map uses exact saved coordinates and skips missing or invalid locations', () => {
  const saved = { id: '1', latitude: 6.6879008, longitude: 80.3922472 };
  const banks = [saved, { id: '2', latitude: null, longitude: null }, { latitude: '6.8', longitude: '80.4' },
    { latitude: NaN, longitude: 80 }, { latitude: 91, longitude: 80 }, { latitude: 7, longitude: Infinity }];
  const result = mappableBanks(banks);
  assert.equal(result.length, 1);
  assert.equal(result[0], saved);
  assert.equal(banks.length, 6);
});

test('empty map centres Sri Lanka without inventing bank pins', () => {
  assert.equal(mappableBanks([]).length, 0);
  assert.equal(banksRegion([]), SRI_LANKA_REGION);
});

test('camera includes distant bank locations and remains usable for coincident pins', () => {
  const banks = [{ latitude: 6.68, longitude: 80.4 }, { latitude: 9.66, longitude: 80.02 }];
  const region = banksRegion(banks);
  for (const bank of banks) {
    assert.ok(Math.abs(bank.latitude - region.latitude) < region.latitudeDelta / 2);
    assert.ok(Math.abs(bank.longitude - region.longitude) < region.longitudeDelta / 2);
  }
  const one = banksRegion([banks[0], banks[0]]);
  assert.equal(one.latitude, banks[0].latitude);
  assert.ok(one.latitudeDelta > 0 && one.longitudeDelta > 0);
});

test('native build configuration uses platform keys without putting them in runtime extras', () => {
  const configure = require('../app.config');
  const previous = [process.env.GOOGLE_MAPS_ANDROID_API_KEY, process.env.GOOGLE_MAPS_IOS_API_KEY];
  try {
    process.env.GOOGLE_MAPS_ANDROID_API_KEY = 'android-test-key';
    process.env.GOOGLE_MAPS_IOS_API_KEY = 'ios-test-key';
    const config = configure({ config: { android: { package: 'test.existing.android' }, ios: { bundleIdentifier: 'test.existing.ios' }, plugins: ['expo-font', 'react-native-maps'] } });
    assert.equal(config.android.package, 'test.existing.android');
    assert.equal(config.ios.bundleIdentifier, 'test.existing.ios');
    assert.equal(config.plugins.filter(p => Array.isArray(p) && p[0] === 'react-native-maps').length, 1);
    assert.equal(config.plugins[1][1].androidGoogleMapsApiKey, 'android-test-key');
    assert.equal(config.plugins[1][1].iosGoogleMapsApiKey, 'ios-test-key');
    assert.equal(config.extra.googleMapsAndroidConfigured, true);
    assert.ok(!JSON.stringify(config.extra).includes('test-key'));
  } finally {
    ['GOOGLE_MAPS_ANDROID_API_KEY', 'GOOGLE_MAPS_IOS_API_KEY'].forEach((name, i) => { if (previous[i] === undefined) delete process.env[name]; else process.env[name] = previous[i]; });
  }
});

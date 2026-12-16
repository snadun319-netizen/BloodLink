const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const SRC_DIR = path.resolve(__dirname, '../src');

function loadModule(relPath, customRequire) {
  const fullPath = path.resolve(SRC_DIR, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require:
      customRequire ||
      ((name) => {
        if (name === '../../i18n' || name === '../i18n' || name.endsWith('/i18n')) {
          return i18n;
        }
        const resolved = ['.ts', '.tsx']
          .map((ext) => path.resolve(path.dirname(fullPath), name + ext))
          .find(fs.existsSync);
        if (resolved) {
          return loadModule(path.relative(SRC_DIR, resolved), customRequire);
        }
        throw new Error(`Unexpected import in i18n test: ${name}`);
      }),
    Date,
    Intl,
    Math,
    Number,
    String,
    RegExp,
    Array,
    Object,
    Map,
    Set,
    Error,
  });
  return exports;
}

const i18n = loadModule('i18n/translations.ts');
const { formatDate, formatMonthYear } = loadModule('profile/utils/format.ts');
const { timeAgo, inboxTime } = loadModule('notifications/utils/timeAgo.ts');
const { unavailableReason } = loadModule('requests/utils/requestProgress.ts');
const { passwordRequirements, getPasswordError } = loadModule('utils/password.ts');
const { getBirthDateError } = loadModule('utils/birthDate.ts');
const { buildCertificateHtml, buildLabReportHtml } = loadModule('shared/pdf/pdfTemplates.ts');

function extractPlaceholders(value) {
  return [...value.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
}

test('English and Sinhala dictionaries have identical keys, non-empty values, and matching placeholders', () => {
  const { en, si } = i18n;
  const enKeys = Object.keys(en).sort();
  const siKeys = Object.keys(si).sort();

  assert.deepEqual(siKeys, enKeys, 'en and si must define the exact same translation keys');

  for (const key of enKeys) {
    assert.equal(typeof si[key], 'string', `si[${key}] must be a string`);
    assert.ok(si[key].trim().length > 0, `si[${key}] must not be empty`);
    assert.deepEqual(
      extractPlaceholders(si[key]),
      extractPlaceholders(en[key]),
      `Placeholder mismatch for key "${key}"`,
    );
  }
});

test('translateDistrict covers all 25 Sri Lankan districts in Sinhala and preserves English', () => {
  const districts = [
    'Ampara',
    'Anuradhapura',
    'Badulla',
    'Batticaloa',
    'Colombo',
    'Galle',
    'Gampaha',
    'Hambantota',
    'Jaffna',
    'Kalutara',
    'Kandy',
    'Kegalle',
    'Kilinochchi',
    'Kurunegala',
    'Mannar',
    'Matale',
    'Matara',
    'Monaragala',
    'Mullaitivu',
    'Nuwara Eliya',
    'Polonnaruwa',
    'Puttalam',
    'Ratnapura',
    'Trincomalee',
    'Vavuniya',
  ];

  assert.equal(Object.keys(i18n.SINHALA_DISTRICTS).length, 25);
  for (const d of districts) {
    assert.equal(i18n.translateDistrict('en', d), d);
    const siDistrict = i18n.translateDistrict('si', d);
    assert.ok(siDistrict && siDistrict !== d, `Expected Sinhala translation for district ${d}`);
  }
});

test('translateDynamic maps common backend messages, statuses, distances, and notification copy to Sinhala', () => {
  assert.equal(
    i18n.translateDynamic('si', 'Invalid email or password'),
    'විද්‍යුත් තැපෑල හෝ මුරපදය වැරදියි.',
  );
  assert.equal(
    i18n.translateDynamic('si', 'Network error'),
    'ජාල දෝෂයකි. කරුණාකර ඔබගේ අන්තර්ජාල සම්බන්ධතාවය පරීක්ෂා කරන්න.',
  );
  assert.equal(
    i18n.translateDynamic('si', '5.2 km away'),
    'කි.මී. 5.2 ක් දුරින්',
  );
  assert.equal(
    i18n.translateDynamic('si', 'Confidential health message'),
    'රහස්‍ය සෞඛ්‍ය පණිවිඩය',
  );
  assert.equal(i18n.translateDynamic('en', 'Invalid email or password'), 'Invalid email or password');
});

test('date, time, eligibility, password, and birth-date helpers render Sinhala when locale is si', () => {
  const formattedDate = formatDate('2026-04-15', 'si');
  assert.match(formattedDate, /අප්‍රේල්/);
  assert.match(formattedDate, /2026/);

  const formattedMonth = formatMonthYear('2026-04-15', 'si');
  assert.match(formattedMonth, /අප්‍රේල්/);

  assert.equal(timeAgo('2026-04-15T11:59:50Z', new Date('2026-04-15T12:00:00Z'), 'si'), 'දැන්');
  const inbox = inboxTime('2026-04-15T11:55:00Z', new Date('2026-04-15T12:00:00Z'), 'si');
  assert.equal(inbox.section, 'අද');
  assert.equal(inbox.label, 'මිනිත්තු 5 කට පෙර');

  const blocked = unavailableReason(
    {
      id: 1,
      bloodGroup: 'O+',
      bloodGroups: ['O+'],
      urgency: 'Critical',
      unitsNeeded: 2,
      collectedUnits: 2,
      status: 'Fulfilled',
      hospitalName: 'National Hospital',
      district: 'Colombo',
      createdAt: '2026-04-15T10:00:00Z',
    },
    'si',
  );
  assert.equal(blocked, 'මෙම රුධිර ඉල්ලීම සම්පූර්ණ වී ඇත.');

  const rules = passwordRequirements('abc', 'si');
  assert.ok(rules.some((r) => /අක්ෂර 8–128/.test(r.label)));
  assert.match(getPasswordError('abc', 'si') || '', /මුරපද අවශ්‍යතා/);

  assert.match(getBirthDateError('2020-01-01', new Date(2026, 0, 1), 'si') || '', /අවුරුදු/);
});

test('PDF templates render Sinhala titles and labels when locale is si while keeping English default', () => {
  const certData = {
    donorName: 'Kasun Perera',
    hospitalName: 'National Blood Center',
    donatedAt: '2026-04-15',
    donationType: 'Whole blood',
    volumeMl: 450,
    bloodGroup: 'O+',
    donationId: 'don-042',
    isMock: false,
  };
  const certEn = buildCertificateHtml(certData);
  assert.match(certEn, /Certificate of Appreciation/);

  const certSi = buildCertificateHtml(certData, 'si');
  assert.match(certSi, /lang="si"/);
  assert.match(certSi, /ඇගයීමේ සහතික පත්‍රය/);
  assert.match(certSi, /සම්පූර්ණ රුධිරය/);

  const labSi = buildLabReportHtml(
    {
      donorName: 'Kasun Perera',
      donationDate: '2026-04-15',
      reportedBy: 'National Blood Center',
      hemoglobin: '14.2 g/dL',
      volumeMl: 450,
      infectiousDiseases: 'Negative',
      allClear: true,
      doctorMessage: 'All parameters within range.',
      isMock: false,
    },
    'si',
  );
  assert.match(labSi, /lang="si"/);
  assert.match(labSi, /රුධිර පරිත්‍යාගයෙන් පසු පරීක්ෂණ සාරාංශය/);
  assert.match(labSi, /සියල්ල යහපත්/);
});

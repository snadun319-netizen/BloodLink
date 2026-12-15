const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadModule(relPath, extraRequires = {}) {
  const file = path.resolve(__dirname, '..', relPath);
  const source = fs.readFileSync(file, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    module: { exports },
    require: (id) => (id in extraRequires ? extraRequires[id] : require(id)),
  });
  return exports;
}

const format = loadModule('src/profile/utils/format.ts');
const eligibility = loadModule('src/profile/utils/eligibility.ts', { './format': format });

test('Asia/Colombo calendar boundary at 18:30 UTC rolls over at Sri Lankan midnight', () => {
  const beforeMidnightLk = new Date('2026-11-05T18:29:59.000Z'); // 23:59:59 LK Nov 5
  const atMidnightLk = new Date('2026-11-05T18:30:00.000Z'); // 00:00:00 LK Nov 6

  assert.equal(format.colomboTodayString(beforeMidnightLk), '2026-11-05');
  assert.equal(format.colomboTodayString(atMidnightLk), '2026-11-06');
  assert.equal(format.formatDate(beforeMidnightLk), '5 Nov 2026');
  assert.equal(format.formatDate(atMidnightLk), '6 Nov 2026');
});

test('date-only YYYY-MM-DD values never shift across device timezones', () => {
  assert.equal(format.formatDate('2026-11-05'), '5 Nov 2026');
  assert.equal(format.formatMonthYear('2026-11-05'), 'Nov 2026');
});

test('daysUntilCalendarDate computes exact remaining days anchored to Asia/Colombo', () => {
  const atMidnightLk = new Date('2026-11-05T18:30:00.000Z'); // LK date is 2026-11-06
  assert.equal(format.daysUntilCalendarDate('2026-11-06', atMidnightLk), 0);
  assert.equal(format.daysUntilCalendarDate('2026-11-07', atMidnightLk), 1);
  assert.equal(format.daysUntilCalendarDate('2026-11-05', atMidnightLk), 0);
});

test('eligibility uses the server date across Sri Lankan midnight', () => {
  const before = eligibility.getEligibility('2026-03-02', new Date('2026-03-01T18:29:00Z'));
  assert.equal(before.eligible, false);
  assert.equal(before.daysRemaining, 1);
  assert.equal(
    eligibility.getEligibility('2026-03-02', new Date('2026-03-01T18:30:00Z')).eligible,
    true,
  );
  assert.equal(eligibility.getEligibility('2026-02-30').eligible, false);
});

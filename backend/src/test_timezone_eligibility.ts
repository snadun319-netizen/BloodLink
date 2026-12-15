import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import { Pool } from 'pg';
dotenv.config();
import {
  colomboToday,
  formatColomboDateTime,
  isValidCalendarDate,
  toColomboDateString,
} from './utils/colomboDate';
import { donationInterval } from './config/donationInterval';

async function main() {
  // Calendar months are the default; fixed days require an explicit override.
  const originalInterval = process.env.DONATION_INTERVAL_DAYS;
  const originalMonths = process.env.DONATION_INTERVAL_MONTHS;
  const originalNodeEnv = process.env.NODE_ENV;
  try {
    delete process.env.DONATION_INTERVAL_DAYS;
    delete process.env.DONATION_INTERVAL_MONTHS;
    assert.equal(donationInterval(), '4 months');

    process.env.DONATION_INTERVAL_DAYS = '120';
    assert.equal(donationInterval(), '120 days');

    process.env.DONATION_INTERVAL_DAYS = '0';
    assert.throws(() => donationInterval(), /Invalid DONATION_INTERVAL_DAYS/);

    process.env.NODE_ENV = 'production';
    process.env.DONATION_INTERVAL_DAYS = '';
    assert.throws(() => donationInterval(), /Invalid DONATION_INTERVAL_DAYS/);
  } finally {
    if (originalMonths === undefined) delete process.env.DONATION_INTERVAL_MONTHS;
    else process.env.DONATION_INTERVAL_MONTHS = originalMonths;
    if (originalInterval === undefined) delete process.env.DONATION_INTERVAL_DAYS;
    else process.env.DONATION_INTERVAL_DAYS = originalInterval;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }

  // 2. Sri Lankan midnight boundary (18:30 UTC == 00:00 Asia/Colombo next day)
  const beforeColomboMidnight = new Date('2026-11-05T18:29:59.000Z'); // 23:59:59 LK on Nov 5
  const atColomboMidnight = new Date('2026-11-05T18:30:00.000Z');     // 00:00:00 LK on Nov 6
  assert.equal(colomboToday(beforeColomboMidnight), '2026-11-05');
  assert.equal(colomboToday(atColomboMidnight), '2026-11-06');

  // 3. Date-only strings never shift regardless of instant conversion
  assert.equal(toColomboDateString('2026-11-05'), '2026-11-05');
  assert.equal(toColomboDateString('2026-11-05T18:30:00.000Z'), '2026-11-06');
  assert.match(formatColomboDateTime(atColomboMidnight), /06 Nov 2026.*Asia\/Colombo/);

  // 4. Calendar date validation rejects invalid dates like Feb 30
  assert.equal(isValidCalendarDate('2026-11-05'), true);
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidCalendarDate('2026-02-29'), false);
  assert.equal(isValidCalendarDate('2026-11-31'), false);
  assert.equal(isValidCalendarDate('05-11-2026'), false);

  const configured = process.env.TEST_DATABASE_URL || process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!configured) throw new Error('Configure a local/test PostgreSQL connection for date arithmetic checks');
  if (!process.env.TEST_DATABASE_URL && !['localhost','127.0.0.1','[::1]'].includes(new URL(configured).hostname)) throw new Error('Remote tests require explicit TEST_DATABASE_URL');
  const db = new Pool({ connectionString: configured, connectionTimeoutMillis: 5000 });
  try {
    for (const [date, expected] of [['2024-01-01','2024-05-01'],['2026-10-31','2027-02-28'],['2023-10-31','2024-02-29'],['2026-12-31','2027-04-30']]) {
      assert.equal((await db.query('SELECT ($1::date+$2::interval)::date::text AS next',[date,'4 months'])).rows[0].next, expected);
    }
    const client = await db.connect();
    try {
      for (const zone of ['UTC','Asia/Colombo','America/Los_Angeles']) {
        await client.query("SELECT set_config('TimeZone',$1,false)",[zone]);
        for (const [instant,date] of [['2026-12-31T18:29:00Z','2026-12-31'],['2026-12-31T18:30:00Z','2027-01-01'],['2026-12-31T18:31:00Z','2027-01-01'],['2024-02-29T18:30:00Z','2024-03-01']]) {
          assert.equal((await client.query("SELECT ($1::timestamptz AT TIME ZONE 'Asia/Colombo')::date::text AS day",[instant])).rows[0].day,date);
        }
      }
    } finally { client.release(); }
  } finally { await db.end(); }
  console.log('PASS: PostgreSQL four-calendar-month arithmetic, month-end clamping and timezone independence across UTC/Colombo/Los Angeles');
  console.log('PASS: Asia/Colombo midnight boundary, calendar validation, and configurable calendar-month eligibility policy');
}

main().catch(error => { console.error(error); process.exitCode = 1; });

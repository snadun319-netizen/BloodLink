import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Pool, PoolClient, QueryResult } from 'pg';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

dotenv.config();

const configured = process.env.TEST_DATABASE_URL || process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;

async function main() {
  if (!configured) {
    throw new Error('Set TEST_DATABASE_URL or DATABASE_URL to run PostGIS spatial tests');
  }
  const url = new URL(configured);
  if (!process.env.TEST_DATABASE_URL && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)) throw new Error('Remote tests require explicit TEST_DATABASE_URL');
  const databaseName = 'bloodlink_postgis_' + crypto.randomBytes(6).toString('hex');
  const admin = new Pool({ connectionString: configured, connectionTimeoutMillis: 5000 });
  let created = false;
  let db: Pool | undefined;

  try {
    const ext = await admin.query("SELECT 1 FROM pg_available_extensions WHERE name = 'postgis'");
    if (!ext.rowCount) {
      console.error('BLOCKED: PostgreSQL PostGIS extension is not installed on the local database server.');
      process.exitCode = 2;
      return;
    }

    await admin.query(`CREATE DATABASE "${databaseName}"`);
    created = true;
    url.pathname = '/' + databaseName;
    process.env.DATABASE_URL = url.toString();
    process.env.NODE_ENV = 'test';

    db = (await import('./db')).pool;
    const { runMigrations } = await import('./migrate');
    await runMigrations(true, db);
    await runMigrations(false, db);

    // Verify PostGIS extension and GiST indexes exist
    const indexes = await db.query(
      `SELECT indexname FROM pg_indexes WHERE indexname IN ('donor_profiles_location_gist', 'organizations_location_gist')`,
    );
    assert.equal(indexes.rowCount, 2, 'Expected both GiST spatial indexes');

    // Verify trigger populates geography points and ST_DWithin / ST_Distance accuracy
    const org = (await db.query(
      `INSERT INTO organizations(name, type, district, latitude, longitude, verification_status, is_active)
       VALUES('Colombo Blood Bank', 'bloodbank', 'Colombo', 6.9027, 79.8612, 'approved', true) RETURNING id, location`,
    )).rows[0];
    assert.ok(org.location, 'Expected organization geography point to be populated by trigger');

    const u1 = (await db.query(`INSERT INTO users(email, password_hash, role, status) VALUES('near@example.com', 'hash', 'donor', 'active') RETURNING id`)).rows[0].id;
    const u2 = (await db.query(`INSERT INTO users(email, password_hash, role, status) VALUES('far@example.com', 'hash', 'donor', 'active') RETURNING id`)).rows[0].id;
    const u3 = (await db.query(`INSERT INTO users(email, password_hash, role, status) VALUES('missing@example.com', 'hash', 'donor', 'active') RETURNING id`)).rows[0].id;

    await db.query(`INSERT INTO donor_profiles(user_id, full_name, blood_group, latitude, longitude) VALUES($1, 'Near Donor', 'O+', 6.9127, 79.8612)`, [u1]);
    await db.query(`INSERT INTO donor_profiles(user_id, full_name, blood_group, latitude, longitude) VALUES($1, 'Far Donor', 'O+', 7.2906, 80.6337)`, [u2]);
    await db.query(`INSERT INTO donor_profiles(user_id, full_name, blood_group) VALUES($1, 'No Pin Donor', 'O+')`, [u3]);

    const res = await db.query(
      `SELECT dp.user_id, (ST_Distance(dp.location, o.location) / 1000.0) AS distance_km
       FROM donor_profiles dp CROSS JOIN organizations o
       WHERE o.id = $1 AND dp.location IS NOT NULL AND o.location IS NOT NULL
         AND ST_DWithin(dp.location, o.location, 10 * 1000.0)`,
      [org.id],
    );
    assert.equal(res.rowCount, 1);
    assert.equal(res.rows[0].user_id, u1);
    assert.ok(res.rows[0].distance_km > 1.0 && res.rows[0].distance_km < 1.5);

    // Move Far Donor inside radius and confirm trigger updates geography point
    await db.query(`UPDATE donor_profiles SET latitude = 6.9030, longitude = 79.8615 WHERE user_id = $1`, [u2]);
    const moved = await db.query(
      `SELECT dp.user_id FROM donor_profiles dp CROSS JOIN organizations o
       WHERE o.id = $1 AND ST_DWithin(dp.location, o.location, 10 * 1000.0)`,
      [org.id],
    );
    assert.equal(moved.rowCount, 2);

    // Existing coordinate backfill, including a profile with no saved pin.
    await db.query('UPDATE donor_profiles SET location=NULL WHERE user_id=$1', [u1]);
    await db.query(fs.readFileSync(path.resolve(__dirname, '../../database/migration_019_postgis_matching.sql'), 'utf8'));
    assert.equal((await db.query('SELECT location IS NOT NULL AS saved FROM donor_profiles WHERE user_id=$1', [u1])).rows[0].saved, true);
    assert.equal((await db.query('SELECT location IS NULL AS missing FROM donor_profiles WHERE user_id=$1', [u3])).rows[0].missing, true);
    await assert.rejects(db.query('UPDATE donor_profiles SET latitude=91 WHERE user_id=$1', [u1]), { code: '23514' });
    const types = (await db.query("SELECT format_type(atttypid,atttypmod) AS type FROM pg_attribute WHERE attrelid='donor_profiles'::regclass AND attname='location'")).rows;
    assert.equal(types[0].type, 'geography(Point,4326)');
    const boundary = (await db.query(`SELECT ST_Distance(d.location,o.location) AS metres,
      ST_DWithin(d.location,o.location,ST_Distance(d.location,o.location)+0.000001) AS on_boundary,
      ST_DWithin(d.location,o.location,ST_Distance(d.location,o.location)-0.001) AS outside_boundary
      FROM donor_profiles d CROSS JOIN organizations o WHERE d.user_id=$1 AND o.id=$2`, [u1,org.id])).rows[0];
    assert.equal(boundary.on_boundary, true);
    assert.equal(boundary.outside_boundary, false);
    await db.query('UPDATE organizations SET latitude=9.66,longitude=80.02 WHERE id=$1',[org.id]);
    assert.equal((await db.query('SELECT count(*) FROM donor_profiles d CROSS JOIN organizations o WHERE o.id=$1 AND ST_DWithin(d.location,o.location,10000)',[org.id])).rows[0].count, '0');
    await db.query('UPDATE organizations SET latitude=6.9027,longitude=79.8612 WHERE id=$1',[org.id]);

    // One shared policy, tested with actual PostgreSQL calendar arithmetic.
    const { donationInterval } = await import('./config/donationInterval');
    delete process.env.DONATION_INTERVAL_DAYS;
    process.env.DONATION_INTERVAL_MONTHS='4';
    for (const [start, expected] of [['2024-01-01','2024-05-01'],['2026-10-31','2027-02-28'],['2023-10-31','2024-02-29'],['2026-12-31','2027-04-30']]) {
      const policyResult: QueryResult = await db.query('SELECT ($1::date+$2::interval)::date AS next',[start,donationInterval()]);
      const result: string = policyResult.rows[0].next;
      assert.equal(result, expected);
    }
    for (const zone of ['UTC','Asia/Colombo','America/Los_Angeles']) {
      const client: PoolClient = await db.connect();
      try {
        await client.query("SELECT set_config('TimeZone',$1,false)",[zone]);
        for (const [instant, expected] of [['2026-12-31T18:29:00Z','2026-12-31'],['2026-12-31T18:30:00Z','2027-01-01'],['2026-12-31T18:31:00Z','2027-01-01']]) {
          assert.equal((await client.query("SELECT ($1::timestamptz AT TIME ZONE 'Asia/Colombo')::date AS day",[instant])).rows[0].day,expected);
        }
      } finally { await client.query("SET TIME ZONE 'UTC'");client.release(); }
    }
    await db.query(`WITH added AS (INSERT INTO users(email,password_hash,role)
      SELECT 'spatial-'||i||'@example.test','synthetic','donor' FROM generate_series(1,10000) i RETURNING id)
      INSERT INTO donor_profiles(user_id,latitude,longitude) SELECT id,5.7+(id%4000)/1000.0,79+(id%3000)/1000.0 FROM added`);
    await db.query('ANALYZE donor_profiles');
    const plan=(await db.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT user_id FROM donor_profiles
      WHERE ST_DWithin(location,ST_SetSRID(ST_MakePoint(79.8612,6.9027),4326)::geography,1000)`)).rows[0]['QUERY PLAN'];
    assert.match(JSON.stringify(plan), /donor_profiles_location_gist/);
    fs.mkdirSync(path.resolve(__dirname,'../../.qa-private/release'),{recursive:true});
    fs.writeFileSync(path.resolve(__dirname,'../../.qa-private/release/spatial-query-plan.json'),JSON.stringify(plan,null,2));
    console.log('PASS: actual PostGIS backfill, coordinate bounds, boundary precision, both pin updates, 10000-donor GiST plan, calendar-month eligibility and timezone boundaries');
    const { withinRadiusSQL, distanceSQL } = await import('./services/coordination.service');
    await db.query('UPDATE donor_profiles SET home_location_confirmed_at=NOW() WHERE user_id=$1',[u1]);
    const selected = async () => (await db!.query(`SELECT ${withinRadiusSQL('dp','o','10')} AS inside,
      ${distanceSQL('dp','o')} AS km FROM donor_profiles dp CROSS JOIN organizations o WHERE dp.user_id=$1 AND o.id=$2`,[u1,org.id])).rows[0];
    assert.equal((await selected()).inside,true,'Confirmed home fallback');
    await db.query(`INSERT INTO donor_current_locations(donor_id,consented,location,accuracy_m,observed_at,expires_at)
      VALUES($1,true,ST_SetSRID(ST_MakePoint(80.6,7.3),4326)::geography,10,NOW(),NOW()+INTERVAL '10 minutes')`,[u1]);
    assert.equal((await selected()).inside,false,'Fresh far GPS overrides nearby home');
    await db.query(`UPDATE donor_current_locations SET expires_at=NOW()-INTERVAL '1 second',observed_at=NOW()-INTERVAL '11 minutes' WHERE donor_id=$1`,[u1]);
    assert.equal((await selected()).inside,true,'Stale GPS falls back home');
    await db.query(`UPDATE donor_profiles SET latitude=7.3,longitude=80.6 WHERE user_id=$1`,[u1]);
    assert.equal((await selected()).inside,false,'Both unavailable or outside');
    await db.query(`UPDATE donor_current_locations SET location=ST_SetSRID(ST_MakePoint(79.8612,6.9027),4326)::geography,
      observed_at=NOW(),expires_at=NOW()+INTERVAL '10 minutes' WHERE donor_id=$1`,[u1]);
    assert.equal((await selected()).inside,true,'Fresh nearby GPS overrides distant home');
    assert.ok(Number((await selected()).km)<0.001);
    await db.query('UPDATE donor_current_locations SET consented=false WHERE donor_id=$1',[u1]);
    assert.equal((await selected()).inside,false,'Withdrawn GPS consent falls back');
    await db.query('UPDATE donor_profiles SET home_location_confirmed_at=NULL WHERE user_id=$1',[u1]);
    assert.equal((await selected()).inside,false,'No confirmed home or current fix excluded');
    const savedHome = (await db.query('SELECT latitude FROM donor_profiles WHERE user_id=$1',[u1])).rows[0].latitude;
    assert.equal(Number(savedHome),7.3,'Temporary GPS never overwrites home');
    console.log('PASS: GPS priority, expiry, consent withdrawal, confirmed-home fallback, no-source exclusion, accurate distance and separate persistence');
    console.log('PASS: PostGIS extension, GiST indexes, triggers, ST_DWithin and ST_Distance verified');
  } finally {
    if (db) await db.end().catch(() => {});
    if (created) {
      await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`).catch(() => {});
    }
    await admin.end().catch(() => {});
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

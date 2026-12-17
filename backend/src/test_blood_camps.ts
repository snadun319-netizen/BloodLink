import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

async function createDisposableDb() {
  const configured = process.env.TEST_DATABASE_URL || process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!configured) throw new Error('Set TEST_DATABASE_URL to a PostgreSQL account with CREATEDB permission');
  const configuredUrl = new URL(configured);
  if (!process.env.TEST_DATABASE_URL && !['localhost', '127.0.0.1', '[::1]'].includes(configuredUrl.hostname)) {
    throw new Error('Remote tests require explicit TEST_DATABASE_URL');
  }
  process.env.DATABASE_URL = configured;
  const baseUrl = new URL(process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/postgres');
  const dbName = `bloodlink_camps_test_${crypto.randomBytes(4).toString('hex')}`;
  const adminUrl = new URL(baseUrl.toString());
  adminUrl.pathname = '/postgres';
  const admin = new Pool({ connectionString: adminUrl.toString() });
  await admin.query(`CREATE DATABASE ${dbName}`);
  const testUrl = new URL(baseUrl.toString());
  testUrl.pathname = `/${dbName}`;
  process.env.DATABASE_URL = testUrl.toString();
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-12345678901234567890';
  process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-1234567890123456';
  return {
    dbName,
    async cleanup() {
      const { pool } = await import('./db');
      await pool.end();
      await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()', [dbName]);
      await admin.query(`DROP DATABASE IF EXISTS ${dbName}`);
      await admin.end();
    },
  };
}

async function reqJson(baseUrl: string, method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, json };
}

async function main() {
  const env = await createDisposableDb();
  let server: http.Server | null = null;
  try {
    const { runMigrations } = await import('./migrate');
    await runMigrations(true);
    const { pool } = await import('./db');
    const { createApp } = await import('./app');
    const { signAccessToken } = await import('./services/jwt.service');
    const { processPushJobs } = await import('./services/notifications.service');

    server = createApp().listen(0);
    await new Promise<void>(resolve => server!.once('listening', resolve));
    const port = (server.address() as import('net').AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Organizations
    const colomboBank = (await pool.query(
      `INSERT INTO organizations(name, type, district, verification_status, is_active, latitude, longitude)
       VALUES('Colombo Blood Bank', 'bloodbank', 'Colombo', 'approved', true, 6.9271, 79.8612) RETURNING id`
    )).rows[0];
    const hospitalOrg = (await pool.query(
      `INSERT INTO organizations(name, type, district, verification_status, is_active, latitude, longitude)
       VALUES('Colombo Hospital', 'hospital', 'Colombo', 'approved', true, 6.9200, 79.8600) RETURNING id`
    )).rows[0];

    // Users: primary blood bank admin, secondary teammate, hospital staff
    const primaryAdmin = (await pool.query(
      `INSERT INTO users(email, password_hash, role, status, organization_id, is_bank_account)
       VALUES('primary.bank@example.com', 'hash', 'bloodbank_staff', 'active', $1, true) RETURNING id`,
      [colomboBank.id]
    )).rows[0];
    const teammate = (await pool.query(
      `INSERT INTO users(email, password_hash, role, status, organization_id, is_bank_account)
       VALUES('teammate.bank@example.com', 'hash', 'bloodbank_staff', 'active', $1, false) RETURNING id`,
      [colomboBank.id]
    )).rows[0];
    const hospitalStaff = (await pool.query(
      `INSERT INTO users(email, password_hash, role, status, organization_id, is_bank_account)
       VALUES('hosp.staff@example.com', 'hash', 'hospital_staff', 'active', $1, false) RETURNING id`,
      [hospitalOrg.id]
    )).rows[0];

    async function makeSession(userId: number, role: string, orgId: number | null, sid: string) {
      await pool.query(
        `INSERT INTO refresh_tokens(user_id, token_hash, family_id, expires_at) VALUES($1, $2, $3, NOW() + INTERVAL '1 day')`,
        [userId, crypto.randomBytes(16).toString('hex'), sid]
      );
      return signAccessToken({ id: String(userId), role, orgId: orgId === null ? null : String(orgId), tokenVersion: 0, sid });
    }

    const primaryToken = await makeSession(primaryAdmin.id, 'bloodbank_staff', colomboBank.id, 's1');
    const teammateToken = await makeSession(teammate.id, 'bloodbank_staff', colomboBank.id, 's2');
    const hospitalToken = await makeSession(hospitalStaff.id, 'hospital_staff', hospitalOrg.id, 's3');

    // Donors:
    // D1: Colombo, opted-in (communications_consent=true), unavailable, unverified blood group, confirmed pin near Colombo (6.9271, 79.8612)
    // D2: Colombo, NOT opted-in (communications_consent=false), confirmed pin near Colombo
    // D3: Gampaha, opted-in (communications_consent=true), confirmed pin 25 km away (7.0840, 80.0098)
    // D4: Colombo, opted-in, simulated=true (excluded)
    // D5: Colombo, opted-in, unconfirmed pin (excluded from radius, included in district)
    async function makeDonor(email: string, opts: { district: string; comms: boolean; confirmed: boolean; lat: number; lng: number; sim?: boolean; locConsent?: boolean }) {
      const u = (await pool.query(
        `INSERT INTO users(email, password_hash, role, status) VALUES($1, 'hash', 'donor', 'active') RETURNING id`,
        [email]
      )).rows[0];
      await pool.query(
        `INSERT INTO donor_profiles(user_id, full_name, district, blood_group, blood_group_verified, is_available,
          consent_status, communications_consent, data_processing_consent, location_consent,
          home_location_confirmed_at, latitude, longitude, is_simulated)
         VALUES($1, $2, $3, 'O+', false, false, 'granted', $4, true, $5, $6, $7, $8, $9)`,
        [u.id, email, opts.district, opts.comms, opts.locConsent ?? true, opts.confirmed ? new Date() : null, opts.lat, opts.lng, opts.sim ?? false]
      );
      return { id: String(u.id), token: await makeSession(u.id, 'donor', null, `d-${u.id}`) };
    }

    const d1 = await makeDonor('d1@example.com', { district: 'Colombo', comms: true, confirmed: true, lat: 6.9271, lng: 79.8612 });
    const d2 = await makeDonor('d2@example.com', { district: 'Colombo', comms: false, confirmed: true, lat: 6.9271, lng: 79.8612 });
    const d3 = await makeDonor('d3@example.com', { district: 'Gampaha', comms: true, confirmed: true, lat: 7.0840, lng: 80.0098 });
    await makeDonor('d4@example.com', { district: 'Colombo', comms: true, confirmed: true, lat: 6.9271, lng: 79.8612, sim: true });
    const d5 = await makeDonor('d5@example.com', { district: 'Colombo', comms: true, confirmed: false, lat: 6.9271, lng: 79.8612 });

    // 12. Flyer upload validation (bad signature rejected, valid PNG accepted)
    const badForm = new FormData();
    badForm.append('flyer', new Blob([Buffer.from('not-a-png')], { type: 'image/png' }), 'flyer.png');
    const badFlyerRes = await fetch(`${baseUrl}/api/institution/camps/flyer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${primaryToken}` },
      body: badForm,
    });
    assert.equal(badFlyerRes.status, 400);

    const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
    const okForm = new FormData();
    okForm.append('flyer', new Blob([pngBytes], { type: 'image/png' }), 'camp-flyer.png');
    const okFlyerRes = await fetch(`${baseUrl}/api/institution/camps/flyer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${primaryToken}` },
      body: okForm,
    });
    assert.equal(okFlyerRes.status, 201);
    const flyerJson = (await okFlyerRes.json()) as { flyer: { id: string } };
    const flyerId = flyerJson.flyer.id;

    // 2. Unauthorized staff cannot create or publish
    const campPayload = {
      title: 'University Blood Camp',
      eventDate: '2027-05-20',
      startTime: '09:00',
      endTime: '15:00',
      venueName: 'New Arts Theatre',
      venueAddress: 'Reid Avenue, Colombo 07',
      district: 'Colombo',
      latitude: 6.9000,
      longitude: 79.8588,
      description: 'Annual university blood donation camp.',
      targetingMode: 'district',
      targetDistrict: 'Colombo',
      radiusKm: null,
      flyerId,
    };
    const teammateCreate = await reqJson(baseUrl, 'POST', '/api/institution/camps', teammateToken, campPayload);
    assert.equal(teammateCreate.status, 403);
    const hospitalCreate = await reqJson(baseUrl, 'POST', '/api/institution/camps', hospitalToken, campPayload);
    assert.equal(hospitalCreate.status, 403);

    // 1. Authorized primary blood bank admin creates Draft camp
    const created = await reqJson(baseUrl, 'POST', '/api/institution/camps', primaryToken, campPayload);
    assert.equal(created.status, 201);
    const campId = created.json.camp.id;
    assert.equal(created.json.camp.status, 'Draft');

    // 3 & 5. District targeting preview: D1 + D5 (excludes D2 without consent, D3 in Gampaha, D4 simulated)
    const districtPreview = await reqJson(baseUrl, 'POST', '/api/institution/camps/preview-recipients', primaryToken, {
      targetingMode: 'district',
      targetDistrict: 'Colombo',
    });
    assert.equal(districtPreview.status, 200);
    assert.equal(districtPreview.json.recipientCount, 2);

    // 4. Radius targeting preview: 5 km around (6.9271, 79.8612) -> only D1 (D5 unconfirmed, D3 25km away)
    const radius5Preview = await reqJson(baseUrl, 'POST', '/api/institution/camps/preview-recipients', primaryToken, {
      targetingMode: 'radius',
      latitude: 6.9271,
      longitude: 79.8612,
      radiusKm: 5,
    });
    assert.equal(radius5Preview.status, 200);
    assert.equal(radius5Preview.json.recipientCount, 1);

    // 50 km around (6.9271, 79.8612) -> D1 + D3
    const radius50Preview = await reqJson(baseUrl, 'POST', '/api/institution/camps/preview-recipients', primaryToken, {
      targetingMode: 'radius',
      latitude: 6.9271,
      longitude: 79.8612,
      radiusKm: 50,
    });
    assert.equal(radius50Preview.status, 200);
    assert.equal(radius50Preview.json.recipientCount, 2);

    // Edit draft to use 5 km radius targeting
    const updated = await reqJson(baseUrl, 'PATCH', `/api/institution/camps/${campId}`, primaryToken, {
      ...campPayload,
      latitude: 6.9271,
      longitude: 79.8612,
      targetingMode: 'radius',
      targetDistrict: null,
      radiusKm: 5,
    });
    assert.equal(updated.status, 200);

    // Unauthorized teammate cannot publish
    const teammatePublish = await reqJson(baseUrl, 'POST', `/api/institution/camps/${campId}/publish`, teammateToken, {});
    assert.equal(teammatePublish.status, 403);

    // Register push device for D1 to verify push job queuing & consent recheck
    const devId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO push_devices(id, user_id, token, family_id) VALUES($1, $2, $3, $4)`,
      [devId, d1.id, 'fcm-token-valid-length-1234567890', `d-${d1.id}`]
    );

    // Publish camp
    const published = await reqJson(baseUrl, 'POST', `/api/institution/camps/${campId}/publish`, primaryToken, {});
    assert.equal(published.status, 200);
    assert.equal(published.json.recipientCount, 1);
    assert.equal(published.json.camp.status, 'Published');

    // 6. Republishing does not send duplicate notifications
    const republished = await reqJson(baseUrl, 'POST', `/api/institution/camps/${campId}/publish`, primaryToken, {});
    assert.equal(republished.status, 200);
    assert.equal(republished.json.alreadyPublished, true);

    // 7. Notification appears in D1's inbox, not D2's
    const d1Inbox = await reqJson(baseUrl, 'GET', '/api/notifications', d1.token);
    assert.equal(d1Inbox.status, 200);
    assert.equal(d1Inbox.json.length, 1);
    assert.equal(d1Inbox.json[0].kind, 'blood_camp');
    assert.equal(d1Inbox.json[0].bloodCampId, String(campId));

    const d2Inbox = await reqJson(baseUrl, 'GET', '/api/notifications', d2.token);
    assert.equal(d2Inbox.status, 200);
    assert.equal(d2Inbox.json.length, 0);

    // 8. D1 opens camp details & downloads flyer
    const notifId = d1Inbox.json[0].id;
    const d1Camp = await reqJson(baseUrl, 'GET', `/api/notifications/${notifId}/camp`, d1.token);
    assert.equal(d1Camp.status, 200);
    assert.equal(d1Camp.json.camp.title, 'University Blood Camp');
    assert.equal(d1Camp.json.camp.flyer.id, flyerId);

    const d1FlyerRes = await fetch(`${baseUrl}/api/notifications/${notifId}/camp/flyer`, {
      headers: { Authorization: `Bearer ${d1.token}` },
    });
    assert.equal(d1FlyerRes.status, 200);

    // 9. Unauthorized donor D2 cannot access D1's camp notification or flyer
    const d2Camp = await reqJson(baseUrl, 'GET', `/api/notifications/${notifId}/camp`, d2.token);
    assert.equal(d2Camp.status, 404);
    const d2FlyerRes = await fetch(`${baseUrl}/api/notifications/${notifId}/camp/flyer`, {
      headers: { Authorization: `Bearer ${d2.token}` },
    });
    assert.equal(d2FlyerRes.status, 404);

    // Push consent recheck: if D1 revokes communications_consent before worker runs, push job is cancelled
    await pool.query(`UPDATE donor_profiles SET communications_consent = false WHERE user_id = $1`, [d1.id]);
    process.env.PUSH_TRANSPORT = 'fcm';
    process.env.FCM_PROJECT_ID = 'bloodlink-test';
    let pushed = false;
    await processPushJobs(async () => { pushed = true; });
    assert.equal(pushed, false);
    const jobRow = (await pool.query(`SELECT status FROM push_delivery_jobs WHERE notification_id = $1`, [notifId])).rows[0];
    assert.equal(jobRow.status, 'cancelled');

    // 10. Cancelling published camp sends cancellation notification to D1
    const cancelled = await reqJson(baseUrl, 'POST', `/api/institution/camps/${campId}/cancel`, primaryToken, {
      reason: 'Venue maintenance',
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json.camp.status, 'Cancelled');
    assert.equal(cancelled.json.notifiedCount, 1);

    const d1InboxAfterCancel = await reqJson(baseUrl, 'GET', '/api/notifications', d1.token);
    assert.equal(d1InboxAfterCancel.json.length, 2);
    assert.equal(d1InboxAfterCancel.json[0].kind, 'blood_camp_cancelled');

    console.log('test_blood_camps: ALL PASSED');
  } finally {
    await new Promise<void>(resolve => (server ? server.close(() => resolve()) : resolve()));
    await env.cleanup();
  }
}

main().catch(error => {
  console.error('test_blood_camps FAILED:', error);
  process.exitCode = 1;
});

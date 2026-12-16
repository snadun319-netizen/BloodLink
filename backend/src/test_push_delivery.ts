import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();
const configured = process.env.TEST_DATABASE_URL || process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;

async function main() {
  if (!configured) throw new Error('A CREATEDB-capable test connection is required');
  const url = new URL(configured);
  if (!process.env.TEST_DATABASE_URL && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Remote tests require explicit TEST_DATABASE_URL');
  }
  const name = 'bloodlink_push_' + crypto.randomBytes(8).toString('hex');
  const admin = new Pool({ connectionString: configured });
  let db: Pool | undefined, server: http.Server | undefined, created = false;
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    url.pathname = '/' + name;
    Object.assign(process.env, {
      DATABASE_URL: url.toString(), NODE_ENV: 'test', RATE_LIMIT_STORE: 'memory',
      PUSH_TRANSPORT: 'fcm', FCM_PROJECT_ID: 'bloodlink-synthetic-test', EMAIL_TRANSPORT: 'console',
      JWT_ACCESS_SECRET: crypto.randomBytes(48).toString('hex'),
      JWT_REFRESH_SECRET: crypto.randomBytes(48).toString('hex'),
    });
    db = (await import('./db')).pool;
    await (await import('./migrate')).runMigrations(true);
    const { issueTokenPair } = await import('./services/token.service');
    const { dispatchMatches } = await import('./services/coordination.service');
    const { processPushJobs } = await import('./services/notifications.service');
    const { transaction } = await import('./transaction');
    const tokens: string[] = [];
    const donors: number[] = [];
    for (let i = 0; i < 2; i++) {
      const id = (await db.query("INSERT INTO users(email,password_hash,role) VALUES($1,'synthetic','donor') RETURNING id", [`push-${i}@example.test`])).rows[0].id;
      donors.push(id);
      await db.query(`INSERT INTO donor_profiles(user_id,blood_group,blood_group_verified,latitude,longitude,
        consent_status,consent_recorded_at,availability_updated_at,home_location_confirmed_at) VALUES($1,'O+',true,6.9,79.86,'granted',NOW(),NOW(),NOW())`, [id]);
      tokens.push((await issueTokenPair({ id: String(id), role: 'donor', orgId: null })).accessToken);
    }
    await db.query('UPDATE donor_profiles SET latitude=7.3,longitude=80.6 WHERE user_id=$1',[donors[0]]);
    await db.query(`INSERT INTO donor_current_locations(donor_id,consented,location,accuracy_m,observed_at,expires_at)
      VALUES($1,true,ST_SetSRID(ST_MakePoint(79.86,6.9),4326)::geography,10,NOW(),NOW()+INTERVAL '10 minutes')`,[donors[0]]);
    server = http.createServer((await import('./app')).createApp());
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}/api`;
    async function request(route: string, token?: string, body?: object, method = body ? 'POST' : 'GET') {
      const result = await fetch(base + route, { method, headers: {
        ...(token && { Authorization: `Bearer ${token}` }), 'Content-Type': 'application/json',
      }, ...(body && { body: JSON.stringify(body) }) });
      return { status: result.status, data: await result.json() };
    }
    assert.equal((await request('/notifications/devices', undefined, { token: 'synthetic-push-token-123456789' })).status, 401);
    const registration = await request('/notifications/devices', tokens[0], { token: 'synthetic-push-token-123456789' });
    assert.equal(registration.status, 201);
    const device = registration.data.device.id;
    assert.deepEqual(Object.keys(registration.data.device), ['id']);
    assert.equal((await request('/notifications/devices', tokens[1], { token: 'synthetic-push-token-123456789' })).status, 409);
    assert.equal((await request(`/notifications/devices/${device}`, tokens[1], undefined, 'DELETE')).status, 200);
    assert.equal((await db.query('SELECT count(*) FROM push_devices WHERE id=$1', [device])).rows[0].count, '1');
    const organization = (await db.query(`INSERT INTO organizations(name,type,latitude,longitude,verification_status)
      VALUES('Synthetic test bank','bloodbank',6.9,79.86,'approved') RETURNING id`)).rows[0].id;
    const requestId = (await db.query(`INSERT INTO blood_requests(organization_id,blood_group,required_units,priority,radius_km,status,approval_status)
      VALUES($1,'O+',1,'Emergency',7,'Active','Approved') RETURNING id`, [organization])).rows[0].id;
    await transaction(client => dispatchMatches(client, requestId));
    const notice = (await db.query('SELECT id FROM notifications WHERE request_id=$1 AND donor_id=$2', [requestId, donors[0]])).rows[0].id;
    await processPushJobs(async () => { throw new Error('Synthetic delivery outage'); });
    assert.equal((await db.query('SELECT status FROM push_delivery_jobs WHERE notification_id=$1', [notice])).rows[0].status, 'pending');
    assert.equal((await db.query('SELECT count(*) FROM notifications WHERE id=$1', [notice])).rows[0].count, '1');
    await db.query("UPDATE push_delivery_jobs SET next_attempt_at=NOW()-INTERVAL '1 second'");
    const sent: { id: number; requestId?: number | null }[] = [];
    await processPushJobs(async (_token, id, associatedRequest) => { sent.push({ id, requestId: associatedRequest }); });
    assert.deepEqual(sent, [{ id: notice, requestId }]);
    assert.equal((await db.query('SELECT status FROM push_delivery_jobs WHERE notification_id=$1', [notice])).rows[0].status, 'sent');
    await db.query("UPDATE push_delivery_jobs SET status='pending',next_attempt_at=NOW()");
    await db.query('UPDATE donor_profiles SET last_donation_date=CURRENT_DATE,next_eligible_date=CURRENT_DATE+120 WHERE user_id=$1', [donors[0]]);
    await processPushJobs(async () => { assert.fail('Interval-restricted donors must not receive eligibility alerts'); });
    assert.equal((await db.query('SELECT status FROM push_delivery_jobs WHERE notification_id=$1', [notice])).rows[0].status, 'cancelled');
    await request(`/notifications/devices/${device}`, tokens[0], undefined, 'DELETE');
    assert.equal((await db.query('SELECT count(*) FROM push_devices WHERE id=$1', [device])).rows[0].count, '0');
    console.log('PASS: real API device authentication and ownership, private responses, request routing payload, durable delivery retry, inbox retention, interval enforcement and owner unregistration');
    console.log('FCM transport was injected for automated checks. No Firebase delivery or physical device was used.');
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())); }
    if (db) await db.end();
    if (created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    await admin.end();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

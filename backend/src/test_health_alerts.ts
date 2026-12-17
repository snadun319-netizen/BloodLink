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
  const dbName = `bloodlink_health_test_${crypto.randomBytes(4).toString('hex')}`;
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

    server = createApp().listen(0);
    await new Promise<void>(resolve => server!.once('listening', resolve));
    const port = (server.address() as import('net').AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Create two institutions: Colombo Blood Bank & Kandy Blood Bank
    const colomboOrg = (await pool.query(
      `INSERT INTO organizations(name, type, district, verification_status, is_active, latitude, longitude)
       VALUES('Colombo Blood Bank', 'bloodbank', 'Colombo', 'approved', true, 6.9271, 79.8612) RETURNING id`
    )).rows[0];
    const kandyOrg = (await pool.query(
      `INSERT INTO organizations(name, type, district, verification_status, is_active, latitude, longitude)
       VALUES('Kandy Blood Bank', 'bloodbank', 'Kandy', 'approved', true, 7.2906, 80.6337) RETURNING id`
    )).rows[0];
    const hospitalOrg = (await pool.query(
      `INSERT INTO organizations(name, type, district, verification_status, is_active, latitude, longitude)
       VALUES('Unrelated Hospital', 'hospital', 'Galle', 'approved', true, 6.0535, 80.2210) RETURNING id`
    )).rows[0];

    const colomboStaff = (await pool.query(
      `INSERT INTO users(email, password_hash, role, status, organization_id, is_bank_account)
       VALUES('colombo.staff@example.com', 'hash', 'bloodbank_staff', 'active', $1, true) RETURNING id`,
      [colomboOrg.id]
    )).rows[0];
    const kandyStaff = (await pool.query(
      `INSERT INTO users(email, password_hash, role, status, organization_id, is_bank_account)
       VALUES('kandy.staff@example.com', 'hash', 'bloodbank_staff', 'active', $1, true) RETURNING id`,
      [kandyOrg.id]
    )).rows[0];
    const hospitalStaff = (await pool.query(
      `INSERT INTO users(email, password_hash, role, status, organization_id, is_bank_account)
       VALUES('galle.hosp@example.com', 'hash', 'hospital_staff', 'active', $1, false) RETURNING id`,
      [hospitalOrg.id]
    )).rows[0];

    // Donor registered in Negombo (Gampaha district)
    const donor = (await pool.query(
      `INSERT INTO users(email, password_hash, role, status)
       VALUES('negombo.donor@example.com', 'hash', 'donor', 'active') RETURNING id`
    )).rows[0];
    await pool.query(
      `INSERT INTO donor_profiles(user_id, full_name, phone, district, blood_group, blood_group_verified, is_available, consent_status, home_location_confirmed_at, latitude, longitude)
       VALUES($1, 'Nimali Perera', '+94771234567', 'Gampaha', 'O+', true, true, 'granted', NOW(), 7.2008, 79.8737)`,
      [donor.id]
    );

    async function issueToken(userId: number, role: string, orgId: number | null) {
      const sid = crypto.randomUUID();
      const userRow = (await pool.query('SELECT token_version FROM users WHERE id = $1', [userId])).rows[0];
      await pool.query(
        `INSERT INTO refresh_tokens(user_id, family_id, token_hash, expires_at)
         VALUES($1, $2, $3, NOW() + INTERVAL '1 day')`,
        [userId, sid, crypto.randomBytes(32).toString('hex')]
      );
      return signAccessToken({ id: String(userId), role, orgId: orgId ? String(orgId) : null, tokenVersion: userRow.token_version, sid });
    }

    const colomboToken = await issueToken(colomboStaff.id, 'bloodbank_staff', colomboOrg.id);
    const kandyToken = await issueToken(kandyStaff.id, 'bloodbank_staff', kandyOrg.id);
    const hospitalToken = await issueToken(hospitalStaff.id, 'hospital_staff', hospitalOrg.id);
    const donorToken = await issueToken(donor.id, 'donor', null);

    // Unrelated hospital cannot target a donor with no donation or visit there
    const unrelatedRes = await reqJson(baseUrl, 'POST', '/api/institution/health-alerts', hospitalToken, {
      donorId: donor.id,
      subject: 'Unauthorized attempt',
      message: 'Should be rejected',
      severity: 'Informational',
    });
    assert.equal(unrelatedRes.status, 404);

    // Donor cannot create health alerts
    const donorCreateRes = await reqJson(baseUrl, 'POST', '/api/institution/health-alerts', donorToken, {
      donorId: donor.id,
      subject: 'Self alert',
      message: 'Should be forbidden',
    });
    assert.equal(donorCreateRes.status, 403);

    // Negombo donor donates in Colombo 200 days ago, and also donated in Kandy 160 days ago
    const d1 = (await pool.query(
      `INSERT INTO donations(donor_id, organization_id, confirmed_by, blood_group, donation_date, units_donated)
       VALUES($1, $2, $3, 'O+', ((NOW() AT TIME ZONE 'Asia/Colombo')::date - INTERVAL '200 days')::date, 1) RETURNING id`,
      [donor.id, colomboOrg.id, colomboStaff.id]
    )).rows[0];
    const d2 = (await pool.query(
      `INSERT INTO donations(donor_id, organization_id, confirmed_by, blood_group, donation_date, units_donated)
       VALUES($1, $2, $3, 'O+', ((NOW() AT TIME ZONE 'Asia/Colombo')::date - INTERVAL '160 days')::date, 1) RETURNING id`,
      [donor.id, kandyOrg.id, kandyStaff.id]
    )).rows[0];

    // Cross-institution recipient lookup works for Colombo even though donor district is Gampaha
    const recipientsRes = await reqJson(baseUrl, 'GET', '/api/institution/health-alerts/recipients', colomboToken);
    assert.equal(recipientsRes.status, 200);
    const matchedRecipient = recipientsRes.json.donors.find((r: any) => r.id === donor.id);
    assert.ok(matchedRecipient);
    assert.equal(matchedRecipient.donations.length, 1);

    // Mismatched donationId (from Kandy) rejected when Colombo creates alert
    const badDonationRes = await reqJson(baseUrl, 'POST', '/api/institution/health-alerts', colomboToken, {
      donorId: donor.id,
      donationId: d2.id,
      subject: 'Bad donation link',
      message: 'Should fail validation',
    });
    assert.equal(badDonationRes.status, 400);

    // Colombo creates an informational / initial screening alert (no clinical deferral)
    const infoAlertRes = await reqJson(baseUrl, 'POST', '/api/institution/health-alerts', colomboToken, {
      donorId: donor.id,
      donationId: d1.id,
      severity: 'Moderate',
      screeningStatus: 'Initial screening result',
      subject: 'Repeat screening recommended',
      message: 'Your initial screening requires a repeat sample at the Colombo counseling desk.',
      recommendedActions: 'Schedule a follow-up visit within 14 days.',
      followUpInstructions: 'Bring your Donor ID.',
      alertStatus: 'Published',
    });
    assert.equal(infoAlertRes.status, 201);
    const infoAlert = infoAlertRes.json.alert;
    assert.ok(infoAlert.notification_id);

    // Verify generic lock-screen/inbox notification has NO sensitive clinical details
    const notifRow = (await pool.query('SELECT title, message FROM notifications WHERE id = $1', [infoAlert.notification_id])).rows[0];
    assert.ok(!notifRow.message.includes('screening'));
    assert.ok(!notifRow.message.includes('Colombo'));

    // Donor lists and opens health alert, then acknowledges it
    const donorListRes = await reqJson(baseUrl, 'GET', '/api/donors/me/health-alerts', donorToken);
    assert.equal(donorListRes.status, 200);
    assert.equal(donorListRes.json.alerts.length, 1);
    assert.ok(donorListRes.json.disclaimer.includes('not a confirmed diagnosis'));

    const donorAckRes = await reqJson(baseUrl, 'POST', `/api/donors/me/health-alerts/${infoAlert.id}/acknowledge`, donorToken, {});
    assert.equal(donorAckRes.status, 200);
    assert.equal(donorAckRes.json.alert.acknowledgement_status, 'Acknowledged');

    // Another institution (Kandy) CANNOT modify or read Colombo's alert audit trail
    const crossUpdateRes = await reqJson(baseUrl, 'PATCH', `/api/institution/health-alerts/${infoAlert.id}`, kandyToken, { alertStatus: 'Withdrawn' });
    assert.equal(crossUpdateRes.status, 403);
    const crossEventsRes = await reqJson(baseUrl, 'GET', `/api/institution/health-alerts/${infoAlert.id}/events`, kandyToken);
    assert.equal(crossEventsRes.status, 403);

    // Kandy creates an active Blood Request and donor accepts it
    const reqCreateRes = await pool.query(
      `INSERT INTO blood_requests(organization_id, created_by, blood_group, blood_groups, required_units, priority, status, approval_status, radius_km)
       VALUES($1, $2, 'O+', ARRAY['O+'], 2, 'Urgent', 'Active', 'Approved', 200) RETURNING id`,
      [kandyOrg.id, kandyStaff.id]
    );
    const reqId = reqCreateRes.rows[0].id;
    await pool.query(
      `INSERT INTO notifications(donor_id, request_id, title, message, kind, category, response_status, responded_at)
       VALUES($1, $2, 'Urgent O+ needed', 'Please donate', 'urgent_request', 'blood_requests', 'accepted', NOW())`,
      [donor.id, reqId]
    );

    // Kandy reviews donor: sees global donation count = 2 across Colombo & Kandy, days_since_last_donation = 160,
    // and sees infoAlert did NOT create an active deferral -> eligibleForApproval is true!
    const review1 = await reqJson(baseUrl, 'GET', `/api/requests/${reqId}/donors/${donor.id}/review`, kandyToken);
    assert.equal(review1.status, 200);
    assert.equal(review1.json.donationSummary.total_donations, 2);
    assert.equal(review1.json.donationSummary.days_since_last_donation, 160);
    assert.equal(review1.json.donationSummary.previous_institutions.length, 2);
    assert.equal(review1.json.safetySummary.total_alerts, 1);
    assert.equal(review1.json.eligibilityReview.eligibleForApproval, true);

    // Now Colombo issues a clinically authorized temporary deferral
    const deferralAlertRes = await reqJson(baseUrl, 'POST', '/api/institution/health-alerts', colomboToken, {
      donorId: donor.id,
      donationId: d1.id,
      severity: 'High',
      screeningStatus: 'Temporary donation deferral',
      subject: 'Temporary deferral pending confirmatory review',
      message: 'Please hold off on donating until confirmatory review completes.',
      alertStatus: 'Published',
      clinicalRestriction: {
        restrictionType: 'temporary_deferral',
        reason: 'Confirmatory follow-up required before next donation',
      },
    });
    assert.equal(deferralAlertRes.status, 201);

    // Kandy now sees the active deferral and CANNOT approve or confirm attendance!
    const review2 = await reqJson(baseUrl, 'GET', `/api/requests/${reqId}/donors/${donor.id}/review`, kandyToken);
    assert.equal(review2.status, 200);
    assert.equal(review2.json.safetySummary.temporary_deferrals, 1);
    assert.equal(review2.json.eligibilityReview.eligibleForApproval, false);

    const blockedApprove = await reqJson(baseUrl, 'POST', `/api/requests/${reqId}/donors/${donor.id}/review`, kandyToken, { decision: 'approved' });
    assert.equal(blockedApprove.status, 409);

    const blockedAttendance = await reqJson(baseUrl, 'POST', `/api/requests/${reqId}/attendance`, kandyToken, { donorId: donor.id });
    assert.equal(blockedAttendance.status, 409);

    // Rejecting without a reason fails 400; rejecting with a reason succeeds 200
    const badReject = await reqJson(baseUrl, 'POST', `/api/requests/${reqId}/donors/${donor.id}/review`, kandyToken, { decision: 'rejected', reason: '' });
    assert.equal(badReject.status, 400);

    // Lift restriction from Colombo and verify eligibility is restored
    const liftRes = await reqJson(baseUrl, 'PATCH', `/api/institution/health-alerts/${deferralAlertRes.json.alert.id}`, colomboToken, {
      alertStatus: 'Resolved',
      resolutionNotes: 'Confirmatory test negative',
      liftRestrictionReason: 'Confirmatory follow-up cleared by blood bank physician',
    });
    assert.equal(liftRes.status, 200);

    const approveOk = await reqJson(baseUrl, 'POST', `/api/requests/${reqId}/donors/${donor.id}/review`, kandyToken, {
      decision: 'approved',
      reason: 'Cleared after review',
    });
    assert.equal(approveOk.status, 200);
    assert.equal(approveOk.json.review.decision, 'approved');

    // Audit trail preserved on Colombo's alert
    const eventsRes = await reqJson(baseUrl, 'GET', `/api/institution/health-alerts/${deferralAlertRes.json.alert.id}/events`, colomboToken);
    assert.equal(eventsRes.status, 200);
    assert.ok(eventsRes.json.events.some((e: any) => e.event_type === 'restriction_lifted'));

    console.log('PASS: Health alerts, cross-institution RBAC, global history, clinical deferrals, and donor request review verified');
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    await env.cleanup();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

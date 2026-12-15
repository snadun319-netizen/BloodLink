import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import * as OTPAuth from 'otpauth';
import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

async function testClamAvProtocol() {
  const { pingScanner, scanDocument } = await import('./services/documentScan.service');
  let mode: 'ok' | 'eicar' | 'malformed' | 'timeout' = 'ok';

  const server = net.createServer(socket => {
    let buffer = Buffer.alloc(0);
    socket.on('data', chunk => {
      const bytes = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      buffer = Buffer.concat([buffer, bytes]);
      const str = buffer.toString('utf8');
      if (str.startsWith('zPING\0')) {
        socket.write('PONG\0');
        socket.end();
        return;
      }
      if (str.startsWith('zINSTREAM\0')) {
        // Wait for terminating 4-byte zero chunk
        const payload = buffer.subarray('zINSTREAM\0'.length);
        let offset = 0;
        let sawEnd = false;
        let body = Buffer.alloc(0);
        while (offset + 4 <= payload.length) {
          const len = payload.readUInt32BE(offset);
          offset += 4;
          if (len === 0) { sawEnd = true; break; }
          if (offset + len > payload.length) break;
          body = Buffer.concat([body, payload.subarray(offset, offset + len)]);
          offset += len;
        }
        if (!sawEnd) return;
        if (mode === 'timeout') return; // intentionally hang
        if (mode === 'malformed') { socket.write('UNEXPECTED_STATUS\0'); socket.end(); return; }
        if (mode === 'eicar' || body.toString('utf8').includes(EICAR_SIGNATURE)) {
          socket.write('stream: Win.Test.EICAR_HDB-1 FOUND\0');
          socket.end();
          return;
        }
        socket.write('stream: OK\0');
        socket.end();
      }
    });
  });

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as net.AddressInfo).port;
  const opts = { host: '127.0.0.1', port, timeoutMs: 300, maxBytes: 1024, required: true };

  try {
    assert.equal((await pingScanner(opts)).status, 'ok');
    assert.deepEqual(await scanDocument(Buffer.from('%PDF-1.4 clean content'), opts), { scanned: true });
    await assert.rejects(() => scanDocument(Buffer.from(EICAR_SIGNATURE), opts), /malware scanning/i);

    mode = 'malformed';
    await assert.rejects(() => scanDocument(Buffer.from('%PDF-1.4 test'), opts), /Document scanning failed/);

    mode = 'timeout';
    await assert.rejects(() => scanDocument(Buffer.from('%PDF-1.4 test'), opts), /timed out/);

    mode = 'ok';
    assert.deepEqual(await scanDocument(Buffer.from('%PDF-1.4 recovered'), opts), { scanned: true });

    await assert.rejects(() => scanDocument(Buffer.alloc(2048, 65), opts), /maximum malware scan size/);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }

  // Outage: port now closed
  await assert.rejects(() => scanDocument(Buffer.from('%PDF-1.4 outage'), opts), /unavailable/);
  console.log('PASS: ClamAV clean, EICAR, malformed, timeout, oversized, outage, and recovery verified');
}

async function main() {
  const configured = process.env.TEST_DATABASE_URL || process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!configured) throw new Error('Set TEST_DATABASE_URL or DATABASE_URL');
  const url = new URL(configured);
  const databaseName = 'bloodlink_sec_' + crypto.randomBytes(6).toString('hex');
  const restoreDbName = 'bloodlink_restore_' + crypto.randomBytes(6).toString('hex');
  const adminPool = new Pool({ connectionString: configured, connectionTimeoutMillis: 5000 });
  let created = false;
  let restored = false;
  let db: Pool | undefined;
  let server: http.Server | undefined;

  try {
    await adminPool.query(`CREATE DATABASE "${databaseName}"`);
    created = true;
    url.pathname = '/' + databaseName;
    process.env.DATABASE_URL = url.toString();
    process.env.NODE_ENV = 'test';
    process.env.TRUST_PROXY = '127.0.0.1';
    process.env.RATE_LIMIT_STORE = 'memory';
    process.env.PUSH_TRANSPORT = 'disabled';
    process.env.EMAIL_TRANSPORT = 'console';
    process.env.JWT_ACCESS_SECRET = crypto.randomBytes(48).toString('hex');
    process.env.JWT_REFRESH_SECRET = crypto.randomBytes(48).toString('hex');

    db = (await import('./db')).pool;
    const { runMigrations } = await import('./migrate');
    const { hashPassword } = await import('./services/password.service');
    const { createApp } = await import('./app');
    const { runRetentionCleanup } = await import('./services/privacy.service');

    await runMigrations(true, db);
    await runMigrations(false, db);

    const app = createApp();
    server = app.listen(0);
    await new Promise<void>(resolve => server!.once('listening', resolve));
    const base = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`;

    const post = async (endpoint: string, body: unknown, token?: string, ip = '198.51.100.1') => {
      const res = await fetch(base + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      });
      return { status: res.status, data: await res.json().catch(() => ({})) as any };
    };
    const patch = async (endpoint: string, body: unknown, token: string) => {
      const res = await fetch(base + endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      return { status: res.status, data: await res.json().catch(() => ({})) as any };
    };

    // ─── TASK 3: Mandatory Admin MFA ──────────────────────────────────────
    const adminPass = 'AdminSecure123!';
    const adminHash = await hashPassword(adminPass);
    const adminUser = (await db.query(
      "INSERT INTO users(email, password_hash, role, status) VALUES('sec.admin@bloodlink.lk', $1, 'admin', 'active') RETURNING id",
      [adminHash],
    )).rows[0];

    const login1 = await post('/api/auth/login', { email: 'sec.admin@bloodlink.lk', password: adminPass });
    assert.equal(login1.status, 200);
    assert.equal(login1.data.mfaRequired, true);
    assert.equal(login1.data.mfaEnrollmentRequired, true);
    assert.equal(login1.data.accessToken, undefined);
    assert.ok(login1.data.qrDataUrl.startsWith('data:image/png;base64,'));
    assert.ok(login1.data.manualKey);

    const totp = new OTPAuth.TOTP({
      issuer: 'BloodLink',
      label: 'sec.admin@bloodlink.lk',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(login1.data.manualKey),
    });
    const code1 = totp.generate();
    const enrolled = await post('/api/auth/mfa/verify-enrollment', {
      challengeToken: login1.data.challengeToken,
      code: code1,
    });
    assert.equal(enrolled.status, 200);
    assert.ok(enrolled.data.accessToken);
    assert.equal(enrolled.data.recoveryCodes.length, 8);

    // Subsequent login must require MFA without issuing tokens
    const login2 = await post('/api/auth/login', { email: 'sec.admin@bloodlink.lk', password: adminPass });
    assert.equal(login2.status, 200);
    assert.equal(login2.data.mfaRequired, true);
    assert.equal(login2.data.mfaEnrollmentRequired, false);
    assert.equal(login2.data.accessToken, undefined);

    // Wrong TOTP fails; replay of enrollment code in same step also fails
    assert.equal((await post('/api/auth/mfa/verify-login', { challengeToken: login2.data.challengeToken, code: '000000' })).status, 401);
    assert.equal((await post('/api/auth/mfa/verify-login', { challengeToken: login2.data.challengeToken, code: code1 })).status, 401);

    // Recovery code works once, then cannot be reused
    const recovery0 = enrolled.data.recoveryCodes[0];
    const recLogin = await post('/api/auth/mfa/verify-login', { challengeToken: login2.data.challengeToken, code: recovery0 });
    assert.equal(recLogin.status, 200);
    assert.equal(recLogin.data.usedRecoveryCode, true);

    const login3 = await post('/api/auth/login', { email: 'sec.admin@bloodlink.lk', password: adminPass });
    assert.equal((await post('/api/auth/mfa/verify-login', { challengeToken: login3.data.challengeToken, code: recovery0 })).status, 401);

    // Invalid challenge fails
    assert.equal((await post('/api/auth/mfa/verify-login', { challengeToken: 'not-a-uuid', code: '123456' })).status, 401);

    // Admin MFA reset with recovery code #1 revokes sessions and issues new enrollment
    const resetRes = await post('/api/auth/mfa/reset', {
      email: 'sec.admin@bloodlink.lk',
      password: adminPass,
      recoveryCode: enrolled.data.recoveryCodes[1],
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.data.mfaEnrollmentRequired, true);
    assert.ok(resetRes.data.manualKey !== login1.data.manualKey);
    console.log('PASS: Admin mandatory MFA enrollment, login challenge, replay protection, recovery codes, and reset verified');

    // ─── TASK 4: Granular Consent, Donor Deletion & Retention Cleanup ──────
    const donorPass = 'DonorSecure123!';
    const donorHash = await hashPassword(donorPass);
    const donorUser = (await db.query(
      "INSERT INTO users(email, password_hash, role, status) VALUES('privacy.donor@example.com', $1, 'donor', 'active') RETURNING id",
      [donorHash],
    )).rows[0];
    await db.query(
      `INSERT INTO donor_profiles(user_id, full_name, phone, nic, blood_group, blood_group_verified, is_available,
         consent_status, consent_recorded_at, availability_updated_at, district, latitude, longitude)
       VALUES($1, 'Privacy Donor', '+94771234567', '199512345678', 'O+', true, true,
         'granted', NOW(), NOW(), 'Colombo', 6.9027, 79.8612)`,
      [donorUser.id],
    );
    await db.query(
      `INSERT INTO verification_documents(id, owner_id, file_name, mime_type, content, scan_status)
       VALUES($1, $2, 'doc.pdf', 'application/pdf', $3, 'clean')`,
      [crypto.randomUUID(), donorUser.id, Buffer.from('%PDF-1.4 test')],
    );

    const donorLogin = await post('/api/auth/login', { email: 'privacy.donor@example.com', password: donorPass }, undefined, '198.51.100.2');
    assert.equal(donorLogin.status, 200);
    const donorToken = donorLogin.data.accessToken;

    const consentRes = await patch('/api/donors/me/consent', {
      locationConsent: false,
      matchingConsent: false,
      emergencyNotificationsConsent: false,
    }, donorToken);
    assert.equal(consentRes.status, 200);
    assert.equal(consentRes.data.locationConsent, false);
    assert.equal(consentRes.data.consentStatus, 'withdrawn');

    const delRes = await post('/api/donors/me/delete-account', { password: donorPass, reason: 'No longer participating' }, donorToken);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.deleted.verificationDocumentsDeleted, 1);

    const deletedProfile = (await db.query('SELECT full_name, phone, nic, deleted_at, location FROM donor_profiles WHERE user_id = $1', [donorUser.id])).rows[0];
    assert.equal(deletedProfile.full_name, 'Deleted Donor');
    assert.equal(deletedProfile.phone, null);
    assert.equal(deletedProfile.nic, null);
    assert.equal(deletedProfile.location, null);
    assert.ok(deletedProfile.deleted_at);

    // Deleted donor can no longer log in
    assert.equal((await post('/api/auth/login', { email: 'privacy.donor@example.com', password: donorPass }, undefined, '198.51.100.3')).status, 401);

    // Retention cleanup (dryRun then live)
    await db.query("INSERT INTO registration_otps(identifier, identifier_type, otp_hash, expires_at) VALUES('old@example.com', 'email', 'hash', NOW() - INTERVAL '48 hours')");
    const dry = await runRetentionCleanup({ dryRun: true });
    assert.ok(dry.summary.expiredOtps >= 1);
    const live = await runRetentionCleanup({ dryRun: false });
    assert.ok(live.summary.expiredOtps >= 1);
    console.log('PASS: Consent management, donor deletion anonymization, and retention cleanup verified');

    await testClamAvProtocol();

    // ─── TASK 5: pg_dump Backup & Restore Test ─────────────────────────────
    const pgDump = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe';
    const pgRestore = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe';
    if (fs.existsSync(pgDump) && fs.existsSync(pgRestore)) {
      const dumpFile = path.join(os.tmpdir(), `${databaseName}.dump`);
      try {
        execFileSync(pgDump, ['-Fc', '-f', dumpFile, url.toString()], { stdio: 'pipe' });
        await adminPool.query(`CREATE DATABASE "${restoreDbName}"`);
        restored = true;
        const restoreUrl = new URL(url.toString());
        restoreUrl.pathname = '/' + restoreDbName;
        execFileSync(pgRestore, ['-d', restoreUrl.toString(), '--no-owner', dumpFile], { stdio: 'pipe' });

        const checkPool = new Pool({ connectionString: restoreUrl.toString() });
        try {
          const ext = await checkPool.query("SELECT extname FROM pg_extension WHERE extname = 'postgis'");
          assert.equal(ext.rowCount, 1);
          const idx = await checkPool.query("SELECT indexname FROM pg_indexes WHERE indexname IN ('donor_profiles_location_gist', 'organizations_location_gist')");
          assert.equal(idx.rowCount, 2);
          const dCount = await checkPool.query('SELECT COUNT(*)::integer AS c FROM donor_profiles');
          assert.equal(dCount.rows[0].c, 1);
        } finally {
          await checkPool.end();
        }
        console.log('PASS: Full pg_dump / pg_restore verified with PostGIS extension and GiST indexes intact');
      } finally {
        if (fs.existsSync(dumpFile)) fs.unlinkSync(dumpFile);
      }
    }
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    if (db) await db.end().catch(() => {});
    if (restored) await adminPool.query(`DROP DATABASE IF EXISTS "${restoreDbName}" WITH (FORCE)`).catch(() => {});
    if (created) await adminPool.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`).catch(() => {});
    await adminPool.end().catch(() => {});
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

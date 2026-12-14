import crypto from 'node:crypto';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { PoolClient } from 'pg';
import { HttpError } from '../transaction';

const TOTP_ISSUER = 'BloodLink';
const MFA_CHALLENGE_TTL_MINUTES = 5;
const MAX_CHALLENGE_ATTEMPTS = 5;

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashRecoveryCode(code: string): string {
  return crypto.createHash('sha256').update(normalizeRecoveryCode(code)).digest('hex');
}

export async function generateTotpEnrollment(email: string): Promise<{
  secret: string;
  otpauthUri: string;
  qrDataUrl: string;
}> {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: TOTP_ISSUER,
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });
  const otpauthUri = totp.toString();
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, { width: 220, margin: 1 });
  return { secret: secret.base32, otpauthUri, qrDataUrl };
}

export function verifyTotpCode(
  secretBase32: string,
  code: string,
  lastUsedStep: number | string | null | undefined,
  nowMs: number = Date.now(),
): { valid: boolean; step?: number } {
  const cleaned = code.trim().replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) return { valid: false };

  const totp = new OTPAuth.TOTP({
    issuer: TOTP_ISSUER,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
  const delta = totp.validate({ token: cleaned, window: 1, timestamp: nowMs });
  if (delta === null) return { valid: false };

  const currentStep = Math.floor(nowMs / 1000 / 30);
  const matchedStep = currentStep + delta;
  if (lastUsedStep !== null && lastUsedStep !== undefined && matchedStep <= Number(lastUsedStep)) {
    return { valid: false };
  }
  return { valid: true, step: matchedStep };
}

export function generateRecoveryCodes(count = 8): { plainCodes: string[]; codeHashes: string[] } {
  const plainCodes: string[] = [];
  const codeHashes: string[] = [];
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j++) {
      raw += alphabet[bytes[j] % alphabet.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    plainCodes.push(formatted);
    codeHashes.push(hashRecoveryCode(formatted));
  }
  return { plainCodes, codeHashes };
}

export async function replaceRecoveryCodes(client: PoolClient, userId: string | number, codeHashes: string[]): Promise<void> {
  await client.query('DELETE FROM admin_mfa_recovery_codes WHERE user_id = $1', [userId]);
  for (const hash of codeHashes) {
    await client.query(
      'INSERT INTO admin_mfa_recovery_codes(user_id, code_hash) VALUES ($1, $2)',
      [userId, hash],
    );
  }
}

export async function consumeRecoveryCode(client: PoolClient, userId: string | number, code: string): Promise<boolean> {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length < 8) return false;
  const hash = hashRecoveryCode(normalized);
  const updated = await client.query(
    `UPDATE admin_mfa_recovery_codes
     SET used_at = NOW()
     WHERE id = (
       SELECT id FROM admin_mfa_recovery_codes
       WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL
       LIMIT 1 FOR UPDATE
     )
     RETURNING id`,
    [userId, hash],
  );
  return (updated.rowCount || 0) > 0;
}

export async function createMfaChallenge(
  client: PoolClient,
  userId: string | number,
  purpose: 'login' | 'enroll',
): Promise<string> {
  const id = crypto.randomUUID();
  await client.query(
    `INSERT INTO mfa_challenges(id, user_id, purpose, expires_at)
     VALUES ($1, $2, $3, NOW() + ($4::integer * INTERVAL '1 minute'))`,
    [id, userId, purpose, MFA_CHALLENGE_TTL_MINUTES],
  );
  return id;
}

export async function lockMfaChallenge(
  client: PoolClient,
  challengeToken: string,
  expectedPurpose: 'login' | 'enroll',
) {
  if (typeof challengeToken !== 'string' || !/^[a-f0-9-]{36}$/i.test(challengeToken)) {
    throw new HttpError(401, 'Invalid MFA challenge');
  }
  const challenge = (await client.query(
    'SELECT * FROM mfa_challenges WHERE id = $1 FOR UPDATE',
    [challengeToken],
  )).rows[0];
  if (!challenge || challenge.purpose !== expectedPurpose || challenge.consumed_at) {
    throw new HttpError(401, 'MFA challenge is invalid or has already been used');
  }
  if (new Date(challenge.expires_at).getTime() <= Date.now()) {
    throw new HttpError(401, 'MFA challenge has expired. Sign in again.');
  }
  if (challenge.attempts >= MAX_CHALLENGE_ATTEMPTS) {
    throw new HttpError(429, 'Too many MFA attempts. Sign in again.');
  }
  return challenge;
}

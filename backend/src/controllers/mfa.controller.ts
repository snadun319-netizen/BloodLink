import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { HttpError, transaction } from '../transaction';
import { verifyPassword } from '../services/password.service';
import { issueTokenPair } from '../services/token.service';
import { logAudit } from '../services/audit.service';
import {
  consumeRecoveryCode,
  createMfaChallenge,
  generateRecoveryCodes,
  generateTotpEnrollment,
  lockMfaChallenge,
  replaceRecoveryCodes,
  verifyTotpCode,
} from '../services/mfa.service';

export async function verifyMfaLogin(req: Request, res: Response) {
  const { challengeToken, code } = req.body;
  if (typeof code !== 'string' || !code.trim()) {
    throw new HttpError(400, 'Enter your 6-digit authenticator code or a recovery code');
  }

  const outcome = await transaction(async client => {
    const challenge = await lockMfaChallenge(client, challengeToken, 'login');
    const user = (await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [challenge.user_id])).rows[0];
    if (!user || user.role !== 'admin' || user.status !== 'active' || !user.mfa_enabled || !user.mfa_secret) {
      throw new HttpError(403, 'Administrator MFA is not active');
    }

    const totpResult = verifyTotpCode(user.mfa_secret, code, user.mfa_last_used_step);
    let usedRecovery = false;
    if (!totpResult.valid) {
      usedRecovery = await consumeRecoveryCode(client, user.id, code);
      if (!usedRecovery) {
        await client.query('UPDATE mfa_challenges SET attempts = attempts + 1 WHERE id = $1', [challenge.id]);
        throw new HttpError(401, 'Invalid or expired MFA code');
      }
    }

    await client.query('UPDATE mfa_challenges SET consumed_at = NOW() WHERE id = $1', [challenge.id]);
    if (totpResult.valid && totpResult.step !== undefined) {
      await client.query('UPDATE users SET mfa_last_used_step = $1, updated_at = NOW() WHERE id = $2', [totpResult.step, user.id]);
    }
    const tokens = await issueTokenPair({ id: String(user.id), role: user.role, orgId: null }, undefined, client);
    return {
      usedRecovery,
      tokens,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organization_id,
        status: user.status,
        mustChangePassword: user.must_change_password,
        mfaEnabled: true,
      },
    };
  });

  await logAudit({
    actorUserId: String(outcome.user.id),
    action: outcome.usedRecovery ? 'ADMIN_MFA_RECOVERY_LOGIN' : 'ADMIN_MFA_LOGIN_VERIFIED',
    targetType: 'user',
    targetId: String(outcome.user.id),
    ipAddress: req.ip,
  });

  return res.json({
    accessToken: outcome.tokens.accessToken,
    refreshToken: outcome.tokens.refreshToken,
    user: outcome.user,
    usedRecoveryCode: outcome.usedRecovery,
  });
}

export async function verifyMfaEnrollment(req: Request, res: Response) {
  const { challengeToken, code } = req.body;
  if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
    throw new HttpError(400, 'Enter the 6-digit code from your authenticator app');
  }

  const outcome = await transaction(async client => {
    const challenge = await lockMfaChallenge(client, challengeToken, 'enroll');
    const user = (await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [challenge.user_id])).rows[0];
    if (!user || user.role !== 'admin' || user.status !== 'active' || !user.mfa_secret) {
      throw new HttpError(403, 'MFA enrollment challenge is invalid');
    }

    const totpResult = verifyTotpCode(user.mfa_secret, code, null);
    if (!totpResult.valid) {
      await client.query('UPDATE mfa_challenges SET attempts = attempts + 1 WHERE id = $1', [challenge.id]);
      throw new HttpError(401, 'Invalid verification code. Check your authenticator clock and try again.');
    }

    const { plainCodes, codeHashes } = generateRecoveryCodes(8);
    await replaceRecoveryCodes(client, user.id, codeHashes);
    await client.query('UPDATE mfa_challenges SET consumed_at = NOW() WHERE id = $1', [challenge.id]);
    await client.query(
      `UPDATE users SET mfa_enabled = true, mfa_enrolled_at = NOW(), mfa_last_used_step = $1, updated_at = NOW() WHERE id = $2`,
      [totpResult.step!, user.id],
    );

    const tokens = await issueTokenPair({ id: String(user.id), role: user.role, orgId: null }, undefined, client);
    return {
      tokens,
      recoveryCodes: plainCodes,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organization_id,
        status: user.status,
        mustChangePassword: user.must_change_password,
        mfaEnabled: true,
      },
    };
  });

  await logAudit({
    actorUserId: String(outcome.user.id),
    action: 'ADMIN_MFA_ENROLLED',
    targetType: 'user',
    targetId: String(outcome.user.id),
    ipAddress: req.ip,
  });

  return res.json({
    accessToken: outcome.tokens.accessToken,
    refreshToken: outcome.tokens.refreshToken,
    user: outcome.user,
    recoveryCodes: outcome.recoveryCodes,
  });
}

export async function getMfaStatus(req: AuthRequest, res: Response) {
  const row = (await transaction(async client => {
    const user = (await client.query(
      'SELECT mfa_enabled, mfa_enrolled_at FROM users WHERE id = $1',
      [req.user!.id],
    )).rows[0];
    const codes = (await client.query(
      'SELECT COUNT(*)::integer AS remaining FROM admin_mfa_recovery_codes WHERE user_id = $1 AND used_at IS NULL',
      [req.user!.id],
    )).rows[0];
    return { user, remaining: codes.remaining };
  }));
  res.json({
    mfaEnabled: !!row.user?.mfa_enabled,
    enrolledAt: row.user?.mfa_enrolled_at || null,
    remainingRecoveryCodes: row.remaining,
  });
}

export async function regenerateRecoveryCodes(req: AuthRequest, res: Response) {
  const { password, code } = req.body;
  if (typeof password !== 'string' || typeof code !== 'string') {
    throw new HttpError(400, 'Current password and authenticator code are required');
  }
  const plainCodes = await transaction(async client => {
    const user = (await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [req.user!.id])).rows[0];
    if (!user || user.role !== 'admin' || !user.mfa_enabled || !user.mfa_secret) {
      throw new HttpError(403, 'Administrator MFA is not enabled');
    }
    if (!await verifyPassword(user.password_hash, password)) {
      throw new HttpError(401, 'Current password is incorrect');
    }
    const totpResult = verifyTotpCode(user.mfa_secret, code, user.mfa_last_used_step);
    if (!totpResult.valid) {
      throw new HttpError(401, 'Invalid or reused authenticator code');
    }
    await client.query('UPDATE users SET mfa_last_used_step = $1, updated_at = NOW() WHERE id = $2', [totpResult.step, user.id]);
    const generated = generateRecoveryCodes(8);
    await replaceRecoveryCodes(client, user.id, generated.codeHashes);
    return generated.plainCodes;
  });

  await logAudit({
    actorUserId: req.user!.id,
    action: 'ADMIN_MFA_RECOVERY_REGENERATED',
    targetType: 'user',
    targetId: req.user!.id,
    ipAddress: req.ip,
  });
  res.json({ recoveryCodes: plainCodes });
}

export async function disableAdminMfa(req: AuthRequest, res: Response) {
  const { password, code } = req.body;
  if (typeof password !== 'string' || typeof code !== 'string') {
    throw new HttpError(400, 'Current password and authenticator code are required');
  }
  await transaction(async client => {
    const user = (await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [req.user!.id])).rows[0];
    if (!user || user.role !== 'admin' || !user.mfa_enabled || !user.mfa_secret) {
      throw new HttpError(403, 'Administrator MFA is not enabled');
    }
    if (!await verifyPassword(user.password_hash, password)) {
      throw new HttpError(401, 'Current password is incorrect');
    }
    const totpResult = verifyTotpCode(user.mfa_secret, code, user.mfa_last_used_step);
    if (!totpResult.valid) {
      throw new HttpError(401, 'Invalid or reused authenticator code');
    }
    await client.query(
      `UPDATE users SET mfa_enabled = false, mfa_secret = NULL, mfa_enrolled_at = NULL,
       mfa_last_used_step = NULL, token_version = token_version + 1, updated_at = NOW() WHERE id = $1`,
      [user.id],
    );
    await client.query('DELETE FROM admin_mfa_recovery_codes WHERE user_id = $1', [user.id]);
    await client.query('UPDATE refresh_tokens SET is_revoked = true WHERE user_id = $1', [user.id]);
  });

  await logAudit({
    actorUserId: req.user!.id,
    action: 'ADMIN_MFA_DISABLED',
    targetType: 'user',
    targetId: req.user!.id,
    ipAddress: req.ip,
  });
  res.json({ success: true, mfaEnabled: false });
}

export async function resetAdminMfa(req: Request, res: Response) {
  const { email, password, recoveryCode } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string' || typeof recoveryCode !== 'string') {
    throw new HttpError(400, 'Email, password, and a valid recovery code are required');
  }
  const normalizedEmail = email.trim().toLowerCase();

  const enrollment = await transaction(async client => {
    const user = (await client.query('SELECT * FROM users WHERE LOWER(email) = $1 FOR UPDATE', [normalizedEmail])).rows[0];
    if (!user || user.role !== 'admin' || user.status !== 'active') {
      throw new HttpError(401, 'Invalid credentials or recovery code');
    }
    if (!await verifyPassword(user.password_hash, password)) {
      throw new HttpError(401, 'Invalid credentials or recovery code');
    }
    const consumed = await consumeRecoveryCode(client, user.id, recoveryCode);
    if (!consumed) {
      throw new HttpError(401, 'Invalid credentials or recovery code');
    }
    const setup = await generateTotpEnrollment(user.email);
    await client.query(
      `UPDATE users SET mfa_enabled = false, mfa_secret = $1, mfa_enrolled_at = NULL,
       mfa_last_used_step = NULL, token_version = token_version + 1, updated_at = NOW() WHERE id = $2`,
      [setup.secret, user.id],
    );
    await client.query('UPDATE refresh_tokens SET is_revoked = true WHERE user_id = $1', [user.id]);
    const challengeToken = await createMfaChallenge(client, user.id, 'enroll');
    return {
      userId: String(user.id),
      challengeToken,
      qrDataUrl: setup.qrDataUrl,
      manualKey: setup.secret,
    };
  });

  await logAudit({
    actorUserId: enrollment.userId,
    action: 'ADMIN_MFA_RESET',
    targetType: 'user',
    targetId: enrollment.userId,
    ipAddress: req.ip,
  });

  res.json({
    mfaRequired: true,
    mfaEnrollmentRequired: true,
    challengeToken: enrollment.challengeToken,
    qrDataUrl: enrollment.qrDataUrl,
    manualKey: enrollment.manualKey,
    expiresInSeconds: 300,
  });
}

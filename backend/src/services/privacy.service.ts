import { PoolClient } from 'pg';
import { pool } from '../db';
import { AuthRequest } from '../middleware/auth.middleware';
import { HttpError, transaction } from '../transaction';
import { audit, lockDonor } from './coordination.service';
import { verifyPassword } from './password.service';

export const CURRENT_CONSENT_VERSION = '2026-12-v1';

export interface RetentionPolicy {
  unverifiedDonorDays: number;
  rejectedDocumentDays: number;
  otpHours: number;
  resetTokenHours: number;
  revokedSessionDays: number;
  pushJobDays: number;
}

function positiveDays(envName: string, fallback: number): number {
  const raw = process.env[envName];
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 3650) {
    throw new Error(`Invalid ${envName}`);
  }
  return n;
}

export function getRetentionPolicy(): RetentionPolicy {
  return {
    unverifiedDonorDays: positiveDays('RETENTION_UNVERIFIED_DONOR_DAYS', 90),
    rejectedDocumentDays: positiveDays('RETENTION_REJECTED_DOC_DAYS', 30),
    otpHours: positiveDays('RETENTION_OTP_HOURS', 24),
    resetTokenHours: positiveDays('RETENTION_RESET_HOURS', 24),
    revokedSessionDays: positiveDays('RETENTION_SESSION_DAYS', 30),
    pushJobDays: positiveDays('RETENTION_PUSH_JOB_DAYS', 30),
  };
}

export async function getDonorConsent(donorId: string) {
  const row = (await pool.query(
    `SELECT consent_version, consent_status, consent_recorded_at,
       location_consent, matching_consent, emergency_notifications_consent,
       communications_consent, data_processing_consent, deleted_at
     FROM donor_profiles WHERE user_id = $1`,
    [donorId],
  )).rows[0];
  if (!row) throw new HttpError(404, 'Donor profile not found');
  return {
    consentVersion: row.consent_version,
    consentStatus: row.consent_status,
    consentRecordedAt: row.consent_recorded_at,
    locationConsent: row.location_consent,
    matchingConsent: row.matching_consent,
    emergencyNotificationsConsent: row.emergency_notifications_consent,
    communicationsConsent: row.communications_consent,
    dataProcessingConsent: row.data_processing_consent,
    deletedAt: row.deleted_at,
  };
}

export async function updateDonorConsent(
  req: AuthRequest,
  input: {
    locationConsent?: boolean;
    matchingConsent?: boolean;
    emergencyNotificationsConsent?: boolean;
    communicationsConsent?: boolean;
    dataProcessingConsent?: boolean;
    consentVersion?: string;
  },
) {
  const allowed = [
    'locationConsent',
    'matchingConsent',
    'emergencyNotificationsConsent',
    'communicationsConsent',
    'dataProcessingConsent',
    'consentVersion',
  ];
  if (!Object.keys(input).length || Object.keys(input).some(k => !allowed.includes(k))) {
    throw new HttpError(400, 'Invalid consent fields');
  }

  await transaction(async client => {
    const donor = await lockDonor(client, req.user!.id);
    const nextLocation = input.locationConsent ?? donor.location_consent;
    const nextMatching = input.matchingConsent ?? donor.matching_consent;
    const nextEmergency = input.emergencyNotificationsConsent ?? donor.emergency_notifications_consent;
    const nextComms = input.communicationsConsent ?? donor.communications_consent;
    const nextProcessing = input.dataProcessingConsent ?? donor.data_processing_consent;
    const nextVersion = typeof input.consentVersion === 'string' && input.consentVersion.trim()
      ? input.consentVersion.trim().slice(0, 32)
      : CURRENT_CONSENT_VERSION;

    for (const v of [nextLocation, nextMatching, nextEmergency, nextComms, nextProcessing]) {
      if (typeof v !== 'boolean') throw new HttpError(400, 'Consent preferences must be booleans');
    }

    const consentStatus = nextMatching && nextProcessing ? 'granted' : 'withdrawn';
    await client.query(
      `UPDATE donor_profiles
       SET location_consent = $1,
           matching_consent = $2,
           emergency_notifications_consent = $3,
           communications_consent = $4,
           data_processing_consent = $5,
           consent_version = $6,
           consent_status = $7,
           consent_recorded_at = NOW(),
           is_available = CASE WHEN $7 = 'withdrawn' THEN false ELSE is_available END,
           updated_at = NOW()
       WHERE user_id = $8`,
      [nextLocation, nextMatching, nextEmergency, nextComms, nextProcessing, nextVersion, consentStatus, req.user!.id],
    );
    await audit(client, req, 'DONOR_CONSENT_UPDATED', 'user', req.user!.id, {
      consentVersion: nextVersion,
      consentStatus,
      locationConsent: nextLocation,
      matchingConsent: nextMatching,
      emergencyNotificationsConsent: nextEmergency,
    });
  });

  return getDonorConsent(req.user!.id);
}

export async function deleteDonorAccount(req: AuthRequest, password: string, reason?: string) {
  if (typeof password !== 'string' || !password) {
    throw new HttpError(400, 'Current password is required to delete your account');
  }
  const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 500) : null;

  return transaction(async client => {
    const user = (await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [req.user!.id])).rows[0];
    if (!user || user.role !== 'donor' || user.status !== 'active') {
      throw new HttpError(403, 'An active donor account is required');
    }
    if (!await verifyPassword(user.password_hash, password)) {
      throw new HttpError(401, 'Current password is incorrect');
    }

    const donationsCount = (await client.query('SELECT COUNT(*)::integer AS count FROM donations WHERE donor_id = $1', [user.id])).rows[0].count;
    const visitsCount = (await client.query('SELECT COUNT(*)::integer AS count FROM donor_visits WHERE donor_id = $1', [user.id])).rows[0].count;

    const deletedDocs = (await client.query('DELETE FROM verification_documents WHERE owner_id = $1 RETURNING id', [user.id])).rowCount || 0;
    const deletedDevices = (await client.query('DELETE FROM push_devices WHERE user_id = $1 RETURNING id', [user.id])).rowCount || 0;
    await client.query('UPDATE donor_verifications SET document_url = NULL WHERE donor_id = $1', [user.id]);
    await client.query("UPDATE notifications SET dismissed_at = COALESCE(dismissed_at, NOW()), closed_at = COALESCE(closed_at, NOW()), read_at = COALESCE(read_at, NOW()) WHERE donor_id = $1", [user.id]);
    await client.query("UPDATE push_delivery_jobs j SET status = 'cancelled', lease_until = NULL FROM notifications n WHERE j.notification_id = n.id AND n.donor_id = $1 AND j.status IN ('pending', 'processing')", [user.id]);

    await client.query(
      `UPDATE donor_profiles
       SET full_name = 'Deleted Donor',
           phone = NULL,
           nic = NULL,
           date_of_birth = NULL,
           address = NULL,
           city = NULL,
           province = NULL,
           latitude = NULL,
           longitude = NULL,
           location = NULL,
           home_location_confirmed_at = NULL,
           is_available = false,
           consent_status = 'withdrawn',
           location_consent = false,
           matching_consent = false,
           emergency_notifications_consent = false,
           communications_consent = false,
           data_processing_consent = false,
           deleted_at = NOW(),
           updated_at = NOW()
       WHERE user_id = $1`,
      [user.id],
    );

    const anonymizedEmail = `deleted-donor-${user.id}@anonymized.invalid`;
    await client.query(
      `UPDATE users
       SET email = $1,
           status = 'suspended',
           token_version = token_version + 1,
           updated_at = NOW()
       WHERE id = $2`,
      [anonymizedEmail, user.id],
    );
    await client.query('UPDATE refresh_tokens SET is_revoked = true WHERE user_id = $1', [user.id]);

    const deletedSummary = {
      profilePiiAnonymized: true,
      verificationDocumentsDeleted: deletedDocs,
      pushDevicesRemoved: deletedDevices,
      sessionsRevoked: true,
    };
    const retainedSummary = {
      donationsRetainedForClinicalAudit: donationsCount,
      visitsRetainedForClinicalAudit: visitsCount,
      auditLogsRetained: true,
    };

    const record = (await client.query(
      `INSERT INTO donor_deletion_requests(user_id, status, reason, retained_records_summary, deleted_records_summary, processed_at)
       VALUES ($1, 'completed', $2, $3, $4, NOW()) RETURNING id, status, requested_at, processed_at`,
      [user.id, cleanReason, JSON.stringify(retainedSummary), JSON.stringify(deletedSummary)],
    )).rows[0];

    await audit(client, req, 'DONOR_ACCOUNT_DELETED', 'user', user.id, {
      requestId: record.id,
      deletedDocuments: deletedDocs,
      deletedDevices,
    });

    return {
      request: record,
      deleted: deletedSummary,
      retained: retainedSummary,
    };
  });
}

export async function runRetentionCleanup(options: { dryRun?: boolean } = {}) {
  const dryRun = !!options.dryRun;
  const policy = getRetentionPolicy();

  return transaction(async (client: PoolClient) => {
    const lock = (await client.query('SELECT pg_try_advisory_xact_lock(178442399) AS locked')).rows[0];
    if (!lock?.locked) {
      throw new HttpError(409, 'Retention cleanup is already running');
    }

    const summary: Record<string, number> = {};

    if (dryRun) {
      summary.expiredOtps = (await client.query("SELECT COUNT(*)::integer AS c FROM registration_otps WHERE expires_at < NOW() - ($1::integer * INTERVAL '1 hour')", [policy.otpHours])).rows[0].c;
      summary.expiredResets = (await client.query("SELECT COUNT(*)::integer AS c FROM password_reset_tokens WHERE expires_at < NOW() - ($1::integer * INTERVAL '1 hour')", [policy.resetTokenHours])).rows[0].c;
      summary.expiredSessions = (await client.query("SELECT COUNT(*)::integer AS c FROM refresh_tokens WHERE (is_revoked OR expires_at < NOW()) AND created_at < NOW() - ($1::integer * INTERVAL '1 day')", [policy.revokedSessionDays])).rows[0].c;
      summary.oldPushJobs = (await client.query("SELECT COUNT(*)::integer AS c FROM push_delivery_jobs WHERE status IN ('sent', 'failed', 'cancelled') AND next_attempt_at < NOW() - ($1::integer * INTERVAL '1 day')", [policy.pushJobDays])).rows[0].c;
      summary.expiredMfaChallenges = (await client.query('SELECT COUNT(*)::integer AS c FROM mfa_challenges WHERE expires_at < NOW()')).rows[0].c;
      summary.rejectedDocuments = (await client.query(
        `SELECT COUNT(*)::integer AS c FROM verification_documents doc
         JOIN donor_verifications dv ON dv.document_url = '/api/documents/' || doc.id::text
         WHERE dv.status = 'rejected' AND dv.reviewed_at < NOW() - ($1::integer * INTERVAL '1 day')`,
        [policy.rejectedDocumentDays],
      )).rows[0].c;
    } else {
      summary.expiredOtps = (await client.query("DELETE FROM registration_otps WHERE expires_at < NOW() - ($1::integer * INTERVAL '1 hour')", [policy.otpHours])).rowCount || 0;
      summary.expiredResets = (await client.query("DELETE FROM password_reset_tokens WHERE expires_at < NOW() - ($1::integer * INTERVAL '1 hour')", [policy.resetTokenHours])).rowCount || 0;
      summary.expiredSessions = (await client.query("DELETE FROM refresh_tokens WHERE (is_revoked OR expires_at < NOW()) AND created_at < NOW() - ($1::integer * INTERVAL '1 day')", [policy.revokedSessionDays])).rowCount || 0;
      summary.oldPushJobs = (await client.query("DELETE FROM push_delivery_jobs WHERE status IN ('sent', 'failed', 'cancelled') AND next_attempt_at < NOW() - ($1::integer * INTERVAL '1 day')", [policy.pushJobDays])).rowCount || 0;
      summary.expiredMfaChallenges = (await client.query('DELETE FROM mfa_challenges WHERE expires_at < NOW()')).rowCount || 0;
      const rejected = await client.query(
        `DELETE FROM verification_documents doc
         USING donor_verifications dv
         WHERE dv.document_url = '/api/documents/' || doc.id::text
           AND dv.status = 'rejected' AND dv.reviewed_at < NOW() - ($1::integer * INTERVAL '1 day')
         RETURNING dv.id`,
        [policy.rejectedDocumentDays],
      );
      summary.rejectedDocuments = rejected.rowCount || 0;
    }

    await client.query(
      'INSERT INTO retention_cleanup_runs(dry_run, summary, completed_at) VALUES ($1, $2, NOW())',
      [dryRun, JSON.stringify(summary)],
    );

    return { dryRun, policy, summary };
  });
}

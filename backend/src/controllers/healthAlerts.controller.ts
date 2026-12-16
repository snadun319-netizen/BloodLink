import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { positiveId, text } from '../middleware/validation.middleware';
import { pool } from '../db';
import { transaction, HttpError } from '../transaction';
import { audit, lockDonor, queueNotificationPush } from '../services/coordination.service';
import { isValidCalendarDate, colomboToday } from '../utils/colomboDate';
import {
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  AlertSeverity,
  AlertStatus,
  CLINICAL_DISCLAIMER,
  DONOR_VISIBLE_ALERT_STATUSES,
  SCREENING_STATUSES,
  ScreeningStatus,
  getActiveClinicalRestrictions,
  recordAlertEvent,
} from '../services/healthAlerts.service';

function safeOptionalText(value: unknown, label: string, max: number): string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f<>]/.test(value)) {
    throw new HttpError(400, `${label} must be at most ${max} valid characters`);
  }
  return value.trim();
}

function safeOptionalDate(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (!isValidCalendarDate(value)) {
    throw new HttpError(400, `${label} must be a valid YYYY-MM-DD date`);
  }
  return value;
}

function parseSeverity(value: unknown): AlertSeverity {
  if (value === undefined || value === null || value === '') return 'Informational';
  if (typeof value !== 'string' || !ALERT_SEVERITIES.includes(value as AlertSeverity)) {
    throw new HttpError(400, 'Select a valid alert severity');
  }
  return value as AlertSeverity;
}

function parseScreeningStatus(value: unknown): ScreeningStatus {
  if (value === undefined || value === null || value === '') return 'Initial screening result';
  if (typeof value !== 'string' || !SCREENING_STATUSES.includes(value as ScreeningStatus)) {
    throw new HttpError(400, 'Select a valid screening status');
  }
  return value as ScreeningStatus;
}

function parseAlertStatus(value: unknown, fallback: AlertStatus = 'Published'): AlertStatus {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string' || !ALERT_STATUSES.includes(value as AlertStatus)) {
    throw new HttpError(400, 'Select a valid alert status');
  }
  return value as AlertStatus;
}

// Clinical messages are visible only to the sending institution and recipient.
export async function listHealthAlerts(req: AuthRequest, res: Response) {
  const alerts = (
    await pool.query(
      `SELECT a.id, a.donor_id, a.donation_id, a.subject, a.message, a.severity, a.finding_category,
              a.screening_status, a.recommended_actions, a.follow_up_instructions, a.contact_details,
              a.effective_date::text, a.review_date::text, a.alert_status,
              a.acknowledgement_status, a.acknowledged_at, a.resolution_notes, a.resolved_at,
              a.created_at, a.updated_at, a.approved_at,
              dp.full_name, dp.phone,
              u.email AS sent_by_email, au.email AS approved_by_email,
              d.donation_date::text AS donation_date,
              (SELECT j.status FROM push_delivery_jobs j WHERE j.notification_id = a.notification_id ORDER BY j.id DESC LIMIT 1) AS push_status,
              (SELECT json_build_object(
                 'id', r.id,
                 'restriction_type', r.restriction_type,
                 'reason', r.reason,
                 'status', r.status,
                 'effective_date', r.effective_date::text,
                 'review_date', r.review_date::text
               )
               FROM donor_health_restrictions r
               WHERE r.health_alert_id = a.id
               ORDER BY r.id DESC LIMIT 1) AS restriction
       FROM health_alerts a
       JOIN donor_profiles dp ON dp.user_id = a.donor_id
       LEFT JOIN users u ON u.id = a.sent_by
       LEFT JOIN users au ON au.id = a.approved_by
       LEFT JOIN donations d ON d.id = a.donation_id
       WHERE a.organization_id = $1
       ORDER BY a.id DESC
       LIMIT 200`,
      [req.user!.orgId],
    )
  ).rows;
  res.json({ alerts });
}

export async function healthAlertRecipients(req: AuthRequest, res: Response) {
  // Cross-institution: any approved institution may issue alerts for donors who donated or visited there,
  // regardless of the donor's registered home district. Blood banks also see same-district donors.
  const donors = (
    await pool.query(
      `SELECT dp.user_id AS id, dp.full_name, dp.phone, dp.district,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'id', d.id,
                  'donation_date', d.donation_date::text,
                  'blood_group', d.blood_group,
                  'units_donated', d.units_donated
                ) ORDER BY d.donation_date DESC, d.id DESC)
                FROM donations d
                WHERE d.donor_id = dp.user_id AND d.organization_id = $1
              ), '[]'::json) AS donations
       FROM donor_profiles dp
       JOIN users u ON u.id = dp.user_id
       WHERE u.role = 'donor' AND u.status = 'active'
         AND EXISTS (
           SELECT 1 FROM organizations o WHERE o.id = $1 AND (
             EXISTS (SELECT 1 FROM donations d WHERE d.donor_id = dp.user_id AND d.organization_id = o.id)
             OR EXISTS (SELECT 1 FROM donor_visits v WHERE v.donor_id = dp.user_id AND v.organization_id = o.id)
             OR (o.type = 'bloodbank' AND NULLIF(LOWER(BTRIM(o.district)), '') = NULLIF(LOWER(BTRIM(dp.district)), ''))
           )
         )
       ORDER BY dp.full_name, dp.user_id
       LIMIT 1000`,
      [req.user!.orgId],
    )
  ).rows;
  res.json({ donors });
}

export async function sendHealthAlert(req: AuthRequest, res: Response) {
  const donorId = positiveId(req.body.donorId);
  const donationId =
    req.body.donationId !== undefined && req.body.donationId !== null && req.body.donationId !== ''
      ? positiveId(req.body.donationId)
      : null;
  const subject = text(req.body.subject, 'subject', 150);
  const message = req.body.message;
  if (
    typeof message !== 'string' ||
    !message.trim() ||
    message.length > 2000 ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f<>]/.test(message)
  ) {
    throw new HttpError(400, 'A private message of 1–2000 characters is required');
  }
  const severity = parseSeverity(req.body.severity);
  const findingCategory = safeOptionalText(req.body.findingCategory, 'Finding category', 100) || 'General follow-up';
  const screeningStatus = parseScreeningStatus(req.body.screeningStatus);
  const recommendedActions = safeOptionalText(req.body.recommendedActions, 'Recommended actions', 2000);
  const followUpInstructions = safeOptionalText(req.body.followUpInstructions, 'Follow-up instructions', 2000);
  const contactDetails = safeOptionalText(req.body.contactDetails, 'Contact details', 255);
  const effectiveDate = safeOptionalDate(req.body.effectiveDate, 'Effective date') || colomboToday();
  const reviewDate = safeOptionalDate(req.body.reviewDate, 'Review date');
  const alertStatus = parseAlertStatus(req.body.alertStatus, 'Published');
  if (!['Draft', 'Pending approval', 'Published', 'Follow-up in progress'].includes(alertStatus)) {
    throw new HttpError(400, 'New alerts must start as Draft, Pending approval, Published, or Follow-up in progress');
  }

  const restrictionInput = req.body.clinicalRestriction as
    | { restrictionType?: unknown; reason?: unknown; reviewDate?: unknown }
    | undefined;
  let restriction: {
    restrictionType: 'temporary_deferral' | 'permanent_deferral';
    reason: string;
    reviewDate: string | null;
  } | null = null;
  if (restrictionInput && typeof restrictionInput === 'object' && restrictionInput.restrictionType) {
    if (
      restrictionInput.restrictionType !== 'temporary_deferral' &&
      restrictionInput.restrictionType !== 'permanent_deferral'
    ) {
      throw new HttpError(400, 'Clinical restriction must be temporary_deferral or permanent_deferral');
    }
    const reason = text(restrictionInput.reason, 'restriction reason', 500);
    const rDate = safeOptionalDate(restrictionInput.reviewDate, 'Restriction review date');
    restriction = {
      restrictionType: restrictionInput.restrictionType,
      reason,
      reviewDate: restrictionInput.restrictionType === 'permanent_deferral' ? null : rDate,
    };
  }

  const alert = await transaction(async (client) => {
    const org = (
      await client.query(
        'SELECT id, type, contact_phone, contact_email FROM organizations WHERE id = $1 AND is_active AND verification_status = $2 FOR SHARE',
        [req.user!.orgId, 'approved'],
      )
    ).rows[0];
    if (!org) throw new HttpError(403, 'Institution is not active and approved');

    await lockDonor(client, donorId);
    const donor = (
      await client.query(
        `SELECT u.id FROM users u
         WHERE u.id = $1 AND u.role = 'donor' AND u.status = 'active'
           AND (
             EXISTS (SELECT 1 FROM donations d WHERE d.donor_id = u.id AND d.organization_id = $2)
             OR EXISTS (SELECT 1 FROM donor_visits v WHERE v.donor_id = u.id AND v.organization_id = $2)
             OR ($3::boolean AND EXISTS (
               SELECT 1 FROM donor_profiles dp JOIN organizations o ON o.id = $2
               WHERE dp.user_id = u.id AND NULLIF(LOWER(BTRIM(o.district)), '') = NULLIF(LOWER(BTRIM(dp.district)), '')
             ))
           )
         FOR SHARE`,
        [donorId, org.id, org.type === 'bloodbank'],
      )
    ).rows[0];
    if (!donor) throw new HttpError(404, 'Active donor not found or not linked to your institution');

    if (donationId !== null) {
      const donationRow = (
        await client.query(
          'SELECT id FROM donations WHERE id = $1 AND donor_id = $2 AND organization_id = $3',
          [donationId, donorId, org.id],
        )
      ).rows[0];
      if (!donationRow) {
        throw new HttpError(400, 'Selected donation record does not belong to this donor at your institution');
      }
    }

    const shouldPublish = alertStatus === 'Published' || alertStatus === 'Follow-up in progress';
    let notificationId: number | null = null;
    if (shouldPublish) {
      // Generic lock-screen & inbox preview only — no clinical details or diagnosis.
      const notification = (
        await client.query(
          `INSERT INTO notifications(donor_id, title, message, kind, category)
           VALUES ($1, 'Confidential health message', 'BloodLink: You have received an important confidential health message. Please sign in to view it.', 'health_advisory', 'doctor')
           RETURNING id`,
          [donorId],
        )
      ).rows[0];
      notificationId = notification.id;
    }

    const row = (
      await client.query(
        `INSERT INTO health_alerts(
           organization_id, donor_id, donation_id, sent_by, subject, message,
           severity, finding_category, screening_status, recommended_actions,
           follow_up_instructions, contact_details, effective_date, review_date,
           alert_status, approved_by, approved_at, notification_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
         RETURNING *`,
        [
          org.id,
          donorId,
          donationId,
          req.user!.id,
          subject,
          message.trim(),
          severity,
          findingCategory,
          screeningStatus,
          recommendedActions,
          followUpInstructions,
          contactDetails || org.contact_phone || org.contact_email || '',
          effectiveDate,
          reviewDate,
          alertStatus,
          shouldPublish ? req.user!.id : null,
          shouldPublish ? new Date() : null,
          notificationId,
        ],
      )
    ).rows[0];

    await recordAlertEvent(client, row.id, req.user!.id, org.id, 'created', `Status: ${alertStatus}; Severity: ${severity}`);
    if (shouldPublish && notificationId !== null) {
      await queueNotificationPush(client, [notificationId]);
      await recordAlertEvent(client, row.id, req.user!.id, org.id, 'published', 'Confidential notification queued');
    }

    if (restriction) {
      await client.query(
        `INSERT INTO donor_health_restrictions(
           donor_id, health_alert_id, organization_id, restriction_type,
           reason, effective_date, review_date, status, authorized_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8)`,
        [
          donorId,
          row.id,
          org.id,
          restriction.restrictionType,
          restriction.reason,
          effectiveDate,
          restriction.reviewDate,
          req.user!.id,
        ],
      );
      await recordAlertEvent(
        client,
        row.id,
        req.user!.id,
        org.id,
        'restriction_created',
        `${restriction.restrictionType}: ${restriction.reason}`,
      );
      await audit(client, req, 'CLINICAL_RESTRICTION_CREATED', 'health_alert', row.id, {
        donorId,
        restrictionType: restriction.restrictionType,
      });
    }

    await audit(client, req, 'HEALTH_ALERT_SENT', 'health_alert', row.id, {
      donorId,
      donationId,
      severity,
      alertStatus,
    });
    return row;
  });

  res.status(201).json({ alert });
}

export async function updateHealthAlert(req: AuthRequest, res: Response) {
  const id = positiveId(req.params.id);
  const nextStatus = req.body.alertStatus !== undefined ? parseAlertStatus(req.body.alertStatus) : undefined;
  const resolutionNotes =
    req.body.resolutionNotes !== undefined
      ? safeOptionalText(req.body.resolutionNotes, 'Resolution notes', 2000)
      : undefined;
  const reviewDate =
    req.body.reviewDate !== undefined ? safeOptionalDate(req.body.reviewDate, 'Review date') : undefined;
  const subject = req.body.subject !== undefined ? text(req.body.subject, 'subject', 150) : undefined;
  const message =
    req.body.message !== undefined ? safeOptionalText(req.body.message, 'Private message', 2000) : undefined;
  const liftReason =
    req.body.liftRestrictionReason !== undefined
      ? safeOptionalText(req.body.liftRestrictionReason, 'Lift restriction reason', 500)
      : undefined;

  const updated = await transaction(async (client) => {
    const existing = (await client.query('SELECT * FROM health_alerts WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!existing) throw new HttpError(404, 'Health alert not found');
    if (String(existing.organization_id) !== req.user!.orgId) {
      throw new HttpError(403, 'Only the issuing institution may update this health alert');
    }

    const finalStatus: AlertStatus = nextStatus || existing.alert_status;
    let notificationId: number | null = existing.notification_id;
    const publishingNow =
      !notificationId && (finalStatus === 'Published' || finalStatus === 'Follow-up in progress');

    if (publishingNow) {
      const notification = (
        await client.query(
          `INSERT INTO notifications(donor_id, title, message, kind, category)
           VALUES ($1, 'Confidential health message', 'BloodLink: You have received an important confidential health message. Please sign in to view it.', 'health_advisory', 'doctor')
           RETURNING id`,
          [existing.donor_id],
        )
      ).rows[0];
      notificationId = notification.id;
      await queueNotificationPush(client, [notification.id]);
    }

    const row = (
      await client.query(
        `UPDATE health_alerts
         SET alert_status = $2::text,
             resolution_notes = COALESCE($3::text, resolution_notes),
             review_date = CASE WHEN $4::boolean THEN $5::date ELSE review_date END,
             subject = COALESCE($6::text, subject),
             message = COALESCE(NULLIF($7::text, ''), message),
             approved_by = COALESCE(approved_by, CASE WHEN $8::boolean THEN $9::integer ELSE NULL END),
             approved_at = COALESCE(approved_at, CASE WHEN $8::boolean THEN NOW() ELSE NULL END),
             resolved_by = CASE WHEN $2::text = 'Resolved' THEN $9::integer ELSE resolved_by END,
             resolved_at = CASE WHEN $2::text = 'Resolved' THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
             notification_id = $10::integer,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          id,
          finalStatus,
          resolutionNotes ?? null,
          reviewDate !== undefined,
          reviewDate ?? null,
          subject ?? null,
          message ?? null,
          publishingNow,
          req.user!.id,
          notificationId,
        ],
      )
    ).rows[0];

    const eventType =
      finalStatus === 'Withdrawn'
        ? 'withdrawn'
        : finalStatus === 'Corrected'
          ? 'corrected'
          : finalStatus === 'Resolved'
            ? 'resolved'
            : publishingNow
              ? 'published'
              : 'updated';
    await recordAlertEvent(
      client,
      id,
      req.user!.id,
      existing.organization_id,
      eventType,
      resolutionNotes || `Updated to ${finalStatus}`,
    );

    if (liftReason) {
      const lifted = await client.query(
        `UPDATE donor_health_restrictions
         SET status = 'lifted', lifted_by = $2, lifted_at = NOW(), lift_reason = $3
         WHERE health_alert_id = $1 AND organization_id = $4 AND status = 'active'
         RETURNING id`,
        [id, req.user!.id, liftReason, existing.organization_id],
      );
      if (lifted.rowCount) {
        await recordAlertEvent(client, id, req.user!.id, existing.organization_id, 'restriction_lifted', liftReason);
        await audit(client, req, 'CLINICAL_RESTRICTION_LIFTED', 'health_alert', id, { liftReason });
      }
    }

    await audit(client, req, `HEALTH_ALERT_${eventType.toUpperCase()}`, 'health_alert', id, {
      status: finalStatus,
    });
    return row;
  });

  res.json({ alert: updated });
}

export async function listHealthAlertEvents(req: AuthRequest, res: Response) {
  const id = positiveId(req.params.id);
  const existing = (await pool.query('SELECT organization_id FROM health_alerts WHERE id = $1', [id])).rows[0];
  if (!existing) throw new HttpError(404, 'Health alert not found');
  if (String(existing.organization_id) !== req.user!.orgId) {
    throw new HttpError(403, 'Only the issuing institution may view this audit trail');
  }
  const events = (
    await pool.query(
      `SELECT e.id, e.event_type, e.note, e.created_at, u.email AS actor_email
       FROM health_alert_events e
       LEFT JOIN users u ON u.id = e.actor_id
       WHERE e.health_alert_id = $1
       ORDER BY e.id DESC`,
      [id],
    )
  ).rows;
  res.json({ events });
}

export async function listDonorHealthAlerts(req: AuthRequest, res: Response) {
  const donorId = req.user!.id;
  const alerts = (
    await pool.query(
      `SELECT a.id, a.subject, a.message, a.severity, a.finding_category, a.screening_status,
              a.recommended_actions, a.follow_up_instructions, a.contact_details,
              a.effective_date::text, a.review_date::text, a.alert_status,
              a.acknowledgement_status, a.acknowledged_at, a.resolution_notes, a.resolved_at,
              a.created_at, a.donation_id, d.donation_date::text AS donation_date,
              o.name AS institution
       FROM health_alerts a
       JOIN organizations o ON o.id = a.organization_id
       LEFT JOIN donations d ON d.id = a.donation_id
       WHERE a.donor_id = $1 AND a.alert_status = ANY($2::text[])
       ORDER BY a.id DESC
       LIMIT 200`,
      [donorId, DONOR_VISIBLE_ALERT_STATUSES],
    )
  ).rows;
  const restrictions = await transaction((client) => getActiveClinicalRestrictions(client, donorId));
  res.json({ alerts, activeRestrictions: restrictions, disclaimer: CLINICAL_DISCLAIMER });
}

export async function donorHealthAlertDetail(req: AuthRequest, res: Response) {
  const id = positiveId(req.params.id);
  const alert = await transaction(async (client) => {
    const row = (
      await client.query(
        `SELECT a.id, a.subject, a.message, a.severity, a.finding_category, a.screening_status,
                a.recommended_actions, a.follow_up_instructions, a.contact_details,
                a.effective_date::text, a.review_date::text, a.alert_status,
                a.acknowledgement_status, a.acknowledged_at, a.resolution_notes, a.resolved_at,
                a.created_at, a.donation_id, d.donation_date::text AS donation_date,
                o.name AS institution
         FROM health_alerts a
         JOIN organizations o ON o.id = a.organization_id
         LEFT JOIN donations d ON d.id = a.donation_id
         WHERE a.id = $1 AND a.donor_id = $2 AND a.alert_status = ANY($3::text[])`,
        [id, req.user!.id, DONOR_VISIBLE_ALERT_STATUSES],
      )
    ).rows[0];
    if (!row) throw new HttpError(404, 'Health alert not found');
    await recordAlertEvent(client, id, req.user!.id, null, 'viewed', 'Donor opened health alert details');
    await audit(client, req, 'HEALTH_ALERT_VIEWED', 'health_alert', id);
    return row;
  });
  res.json({ alert, disclaimer: CLINICAL_DISCLAIMER });
}

export async function acknowledgeDonorHealthAlert(req: AuthRequest, res: Response) {
  const id = positiveId(req.params.id);
  const alert = await transaction(async (client) => {
    const existing = (
      await client.query(
        `SELECT id, acknowledgement_status, acknowledged_at
         FROM health_alerts
         WHERE id = $1 AND donor_id = $2 AND alert_status = ANY($3::text[])
         FOR UPDATE`,
        [id, req.user!.id, DONOR_VISIBLE_ALERT_STATUSES],
      )
    ).rows[0];
    if (!existing) throw new HttpError(404, 'Health alert not found');
    const row = (
      await client.query(
        `UPDATE health_alerts
         SET acknowledgement_status = 'Acknowledged',
             acknowledged_at = COALESCE(acknowledged_at, NOW()),
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, acknowledgement_status, acknowledged_at`,
        [id],
      )
    ).rows[0];
    if (existing.acknowledgement_status !== 'Acknowledged') {
      await recordAlertEvent(client, id, req.user!.id, null, 'acknowledged', 'Donor acknowledged receipt');
      await audit(client, req, 'HEALTH_ALERT_ACKNOWLEDGED', 'health_alert', id);
    }
    return row;
  });
  res.json({ alert });
}

export async function donorHealthAlert(req: AuthRequest, res: Response) {
  const notificationId = positiveId(req.params.id);
  const alert = await transaction(async (client) => {
    const row = (
      await client.query(
        `SELECT a.id, a.subject, a.message, a.severity, a.finding_category, a.screening_status,
                a.recommended_actions, a.follow_up_instructions, a.contact_details,
                a.effective_date::text, a.review_date::text, a.alert_status,
                a.acknowledgement_status, a.acknowledged_at, a.resolution_notes, a.resolved_at,
                a.created_at, a.donation_id, d.donation_date::text AS donation_date,
                o.name AS institution
         FROM health_alerts a
         JOIN organizations o ON o.id = a.organization_id
         LEFT JOIN donations d ON d.id = a.donation_id
         WHERE a.notification_id = $1 AND a.donor_id = $2 AND a.alert_status = ANY($3::text[])`,
        [notificationId, req.user!.id, DONOR_VISIBLE_ALERT_STATUSES],
      )
    ).rows[0];
    if (!row) throw new HttpError(404, 'Health message not found');
    await recordAlertEvent(client, row.id, req.user!.id, null, 'viewed', 'Donor opened health alert via inbox');
    await audit(client, req, 'HEALTH_ALERT_VIEWED', 'health_alert', row.id);
    return row;
  });
  res.json({ alert, disclaimer: CLINICAL_DISCLAIMER });
}

export async function adminListHealthAlerts(req: AuthRequest, res: Response) {
  const alerts = (
    await pool.query(
      `SELECT a.id, a.donor_id, a.organization_id, o.name AS institution,
              a.donation_id, a.subject, a.severity, a.finding_category, a.screening_status,
              a.alert_status, a.acknowledgement_status, a.acknowledged_at,
              a.review_date::text, a.created_at, u.email AS sent_by_email,
              (SELECT COUNT(*)::integer FROM donor_health_restrictions r WHERE r.health_alert_id = a.id AND r.status = 'active') AS active_restrictions
       FROM health_alerts a
       JOIN organizations o ON o.id = a.organization_id
       LEFT JOIN users u ON u.id = a.sent_by
       ORDER BY a.id DESC
       LIMIT 200`,
    )
  ).rows;
  await transaction((client) => audit(client, req, 'ADMIN_HEALTH_ALERTS_VIEWED', 'health_alert', 0));
  res.json({ alerts });
}

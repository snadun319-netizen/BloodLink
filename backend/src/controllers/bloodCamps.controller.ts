import crypto from 'node:crypto';
import path from 'node:path';
import { RequestHandler, Response } from 'express';
import multer from 'multer';
import { pool } from '../db';
import { AuthRequest } from '../middleware/auth.middleware';
import { DISTRICTS, positiveId, text } from '../middleware/validation.middleware';
import { audit, queueNotificationPush } from '../services/coordination.service';
import { scanDocument } from '../services/documentScan.service';
import {
  assertCampScheduleNotPast,
  campEligibleDonorWhere,
  CAMP_RADII,
  countCampRecipients,
  isValidUuidV4,
  markCompletedCamps,
  requirePrimaryBloodBankAdmin,
  strictCampTargetingEnforced,
  validateCampInput,
} from '../services/bloodCamps.service';
import { HttpError, transaction } from '../transaction';

const parseFlyer = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 64, parts: 2, headerPairs: 50 },
  fileFilter: (_req, file, callback) => {
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype)) {
      return callback(new HttpError(400, 'Upload a PDF, JPEG or PNG flyer'));
    }
    callback(null, true);
  },
}).single('flyer');

export const campFlyerUpload: RequestHandler = (req, res, next) => {
  parseFlyer(req, res, error => {
    if (!error) return next();
    if (error instanceof HttpError || error instanceof multer.MulterError) return next(error);
    next(new HttpError(400, 'Invalid multipart upload'));
  });
};

function validatedFlyerFile(file: Express.Multer.File | undefined) {
  if (!file?.buffer?.length) throw new HttpError(400, 'A camp flyer file is required');
  const signatures: Record<string, { prefix: Buffer; extensions: string[] }> = {
    'application/pdf': { prefix: Buffer.from('%PDF-'), extensions: ['.pdf'] },
    'image/png': { prefix: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), extensions: ['.png'] },
    'image/jpeg': { prefix: Buffer.from([255, 216, 255]), extensions: ['.jpg', '.jpeg'] },
  };
  const policy = signatures[file.mimetype];
  const name = text(path.basename(file.originalname), 'file name', 255);
  if (
    !policy ||
    !policy.extensions.includes(path.extname(name).toLowerCase()) ||
    !file.buffer.subarray(0, policy.prefix.length).equals(policy.prefix) ||
    /[:\\/]/.test(name)
  ) {
    throw new HttpError(400, 'Flyer content, file extension and MIME type must match');
  }
  return { name, mime: file.mimetype, content: file.buffer };
}

function serializeCamp(row: any) {
  return {
    id: String(row.id),
    title: row.title,
    eventDate: String(row.event_date).slice(0, 10),
    startTime: String(row.start_time).slice(0, 5),
    endTime: String(row.end_time).slice(0, 5),
    venueName: row.venue_name,
    venueAddress: row.venue_address,
    district: row.district,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    description: row.description,
    targetingMode: row.targeting_mode,
    targetDistrict: row.target_district || null,
    radiusKm: row.radius_km == null ? null : Number(row.radius_km),
    flyer: row.flyer_id
      ? {
          id: row.flyer_id,
          fileName: row.flyer_file_name,
          mimeType: row.flyer_mime_type,
        }
      : null,
    status: row.status,
    recipientCount: Number(row.recipient_count || 0),
    publishedAt: row.published_at || null,
    cancelledAt: row.cancelled_at || null,
    cancellationReason: row.cancellation_reason || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listCamps(req: AuthRequest, res: Response) {
  const actor = await requirePrimaryBloodBankAdmin(pool, req);
  await markCompletedCamps(pool);
  const rows = (
    await pool.query(
      `SELECT c.*, f.file_name AS flyer_file_name, f.mime_type AS flyer_mime_type
       FROM blood_camps c
       LEFT JOIN blood_camp_flyers f ON f.id = c.flyer_id
       WHERE c.organization_id = $1
       ORDER BY c.id DESC
       LIMIT 200`,
      [actor.organizationId],
    )
  ).rows;
  res.json({ camps: rows.map(serializeCamp) });
}

export async function uploadCampFlyer(req: AuthRequest, res: Response) {
  const actor = await requirePrimaryBloodBankAdmin(pool, req);
  const file = validatedFlyerFile(req.file);
  const scan = await scanDocument(file.content);
  const scanStatus = scan.scanned ? 'clean' : 'skipped_dev';
  const flyerId = crypto.randomUUID();

  await transaction(async client => {
    await requirePrimaryBloodBankAdmin(client, req);
    await client.query(
      `INSERT INTO blood_camp_flyers(id, organization_id, uploaded_by, file_name, mime_type, content, scan_status, scanned_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $7 = 'clean' THEN NOW() ELSE NULL END)`,
      [flyerId, actor.organizationId, actor.userId, file.name, file.mime, file.content, scanStatus],
    );
    await audit(client, req, 'BLOOD_CAMP_FLYER_UPLOADED', 'blood_camp_flyer', actor.organizationId, {
      flyerId,
      mimeType: file.mime,
      scanStatus,
    });
  });

  res.status(201).json({
    flyer: {
      id: flyerId,
      fileName: file.name,
      mimeType: file.mime,
      scanStatus,
    },
  });
}

export async function downloadInstitutionCampFlyer(req: AuthRequest, res: Response) {
  const actor = await requirePrimaryBloodBankAdmin(pool, req);
  const flyerId = req.params.flyerId;
  if (!isValidUuidV4(flyerId)) throw new HttpError(400, 'Invalid flyer ID');
  const row = (
    await pool.query(
      `SELECT file_name, mime_type, content FROM blood_camp_flyers
       WHERE id = $1 AND organization_id = $2`,
      [flyerId, actor.organizationId],
    )
  ).rows[0];
  if (!row) throw new HttpError(404, 'Flyer not found');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.attachment(row.file_name).type(row.mime_type).send(row.content);
}

export async function previewCampRecipients(req: AuthRequest, res: Response) {
  await requirePrimaryBloodBankAdmin(pool, req);
  const mode = req.body.targetingMode;
  if (mode !== 'district' && mode !== 'radius') {
    throw new HttpError(400, 'Targeting mode must be district or radius');
  }
  let targetDistrict: string | null = null;
  let latitude = 7.8731;
  let longitude = 80.7718;
  let radiusKm: number | null = null;

  if (mode === 'district') {
    if (typeof req.body.targetDistrict !== 'string' || !DISTRICTS.includes(req.body.targetDistrict)) {
      throw new HttpError(400, 'Select a valid target district');
    }
    targetDistrict = req.body.targetDistrict;
  } else {
    const parsedLat = Number(req.body.latitude);
    const parsedLng = Number(req.body.longitude);
    const parsedRadius = Number(req.body.radiusKm);
    if (!Number.isFinite(parsedLat) || parsedLat < 5.5 || parsedLat > 10.2 || !Number.isFinite(parsedLng) || parsedLng < 79.2 || parsedLng > 82.2) {
      throw new HttpError(400, 'Select a valid camp location on the map');
    }
    if (!CAMP_RADII.includes(parsedRadius as (typeof CAMP_RADII)[number])) {
      throw new HttpError(400, 'Radius must be 5, 10, 20, or 50 km');
    }
    latitude = parsedLat;
    longitude = parsedLng;
    radiusKm = parsedRadius;
  }

  const recipientCount = await countCampRecipients(pool, {
    targetingMode: mode,
    targetDistrict,
    latitude,
    longitude,
    radiusKm,
  });
  res.json({ recipientCount });
}

export async function createCamp(req: AuthRequest, res: Response) {
  const input = validateCampInput(req.body);
  assertCampScheduleNotPast(input.eventDate, input.startTime);

  const camp = await transaction(async client => {
    const actor = await requirePrimaryBloodBankAdmin(client, req);
    if (input.flyerId) {
      const flyerOk = await client.query(
        'SELECT id FROM blood_camp_flyers WHERE id = $1 AND organization_id = $2',
        [input.flyerId, actor.organizationId],
      );
      if (!flyerOk.rowCount) throw new HttpError(400, 'Flyer attachment not found for this blood bank');
    }
    const inserted = (
      await client.query(
        `INSERT INTO blood_camps(
           organization_id, created_by, title, event_date, start_time, end_time,
           venue_name, venue_address, district, latitude, longitude, description,
           targeting_mode, target_district, radius_km, flyer_id, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 'Draft')
         RETURNING *`,
        [
          actor.organizationId,
          actor.userId,
          input.title,
          input.eventDate,
          input.startTime,
          input.endTime,
          input.venueName,
          input.venueAddress,
          input.district,
          input.latitude,
          input.longitude,
          input.description,
          input.targetingMode,
          input.targetDistrict,
          input.radiusKm,
          input.flyerId,
        ],
      )
    ).rows[0];
    await audit(client, req, 'BLOOD_CAMP_CREATED', 'blood_camp', inserted.id, {
      targetingMode: input.targetingMode,
      targetDistrict: input.targetDistrict,
      radiusKm: input.radiusKm,
    });
    const full = (
      await client.query(
        `SELECT c.*, f.file_name AS flyer_file_name, f.mime_type AS flyer_mime_type
         FROM blood_camps c LEFT JOIN blood_camp_flyers f ON f.id = c.flyer_id
         WHERE c.id = $1`,
        [inserted.id],
      )
    ).rows[0];
    return serializeCamp(full);
  });

  res.status(201).json({ camp });
}

export async function updateCamp(req: AuthRequest, res: Response) {
  const campId = positiveId(req.params.id);
  const input = validateCampInput(req.body);
  assertCampScheduleNotPast(input.eventDate, input.startTime);

  const camp = await transaction(async client => {
    const actor = await requirePrimaryBloodBankAdmin(client, req);
    const existing = (
      await client.query(
        'SELECT * FROM blood_camps WHERE id = $1 AND organization_id = $2 FOR UPDATE',
        [campId, actor.organizationId],
      )
    ).rows[0];
    if (!existing) throw new HttpError(404, 'Blood camp not found');
    if (existing.status !== 'Draft') {
      throw new HttpError(409, 'Only draft blood camps can be edited');
    }
    if (input.flyerId) {
      const flyerOk = await client.query(
        'SELECT id FROM blood_camp_flyers WHERE id = $1 AND organization_id = $2',
        [input.flyerId, actor.organizationId],
      );
      if (!flyerOk.rowCount) throw new HttpError(400, 'Flyer attachment not found for this blood bank');
    }
    await client.query(
      `UPDATE blood_camps
       SET title = $1, event_date = $2, start_time = $3, end_time = $4,
           venue_name = $5, venue_address = $6, district = $7, latitude = $8, longitude = $9,
           description = $10, targeting_mode = $11, target_district = $12, radius_km = $13,
           flyer_id = $14, updated_at = NOW()
       WHERE id = $15`,
      [
        input.title,
        input.eventDate,
        input.startTime,
        input.endTime,
        input.venueName,
        input.venueAddress,
        input.district,
        input.latitude,
        input.longitude,
        input.description,
        input.targetingMode,
        input.targetDistrict,
        input.radiusKm,
        input.flyerId,
        campId,
      ],
    );
    await audit(client, req, 'BLOOD_CAMP_UPDATED', 'blood_camp', campId, {
      targetingMode: input.targetingMode,
      targetDistrict: input.targetDistrict,
      radiusKm: input.radiusKm,
    });
    const full = (
      await client.query(
        `SELECT c.*, f.file_name AS flyer_file_name, f.mime_type AS flyer_mime_type
         FROM blood_camps c LEFT JOIN blood_camp_flyers f ON f.id = c.flyer_id
         WHERE c.id = $1`,
        [campId],
      )
    ).rows[0];
    return serializeCamp(full);
  });

  res.json({ camp });
}

export async function publishCamp(req: AuthRequest, res: Response) {
  const campId = positiveId(req.params.id);

  const result = await transaction(async client => {
    const actor = await requirePrimaryBloodBankAdmin(client, req);
    const camp = (
      await client.query(
        `SELECT c.*, f.file_name AS flyer_file_name, f.mime_type AS flyer_mime_type
         FROM blood_camps c LEFT JOIN blood_camp_flyers f ON f.id = c.flyer_id
         WHERE c.id = $1 AND c.organization_id = $2 FOR UPDATE OF c`,
        [campId, actor.organizationId],
      )
    ).rows[0];
    if (!camp) throw new HttpError(404, 'Blood camp not found');
    if (camp.status === 'Published') {
      return { camp: serializeCamp(camp), recipientCount: Number(camp.recipient_count || 0), alreadyPublished: true };
    }
    if (camp.status !== 'Draft') {
      throw new HttpError(409, 'Only draft blood camps can be published');
    }

    const eventDate = String(camp.event_date).slice(0, 10);
    const startTime = String(camp.start_time).slice(0, 8);
    assertCampScheduleNotPast(eventDate, startTime);

    const insertedNotifications = await client.query(
      `INSERT INTO notifications(blood_camp_id, donor_id, title, message, kind, category, dedupe_key)
       SELECT $6::integer, dp.user_id, 'Blood Donation Camp',
              'A blood donation camp has been announced near your area. Open BloodLink to view the event details.',
              'blood_camp', 'system', 'camp:' || $6::text || ':' || dp.user_id::text
       FROM donor_profiles dp
       JOIN users u ON u.id = dp.user_id
       WHERE ${campEligibleDonorWhere()}
       ON CONFLICT (blood_camp_id, donor_id, kind) WHERE blood_camp_id IS NOT NULL DO NOTHING
       RETURNING id`,
      [
        camp.targeting_mode,
        camp.target_district,
        Number(camp.latitude),
        Number(camp.longitude),
        camp.radius_km == null ? null : Number(camp.radius_km),
        campId,
      ],
    );

    const notificationIds = insertedNotifications.rows.map(row => row.id as number);
    await queueNotificationPush(client, notificationIds);

    const recipientCount = notificationIds.length;
    const updated = (
      await client.query(
        `UPDATE blood_camps
         SET status = 'Published', published_by = $1, published_at = NOW(), recipient_count = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [actor.userId, recipientCount, campId],
      )
    ).rows[0];

    await audit(client, req, 'BLOOD_CAMP_PUBLISHED', 'blood_camp', campId, {
      recipientCount,
      targetingMode: camp.targeting_mode,
      targetDistrict: camp.target_district,
      radiusKm: camp.radius_km == null ? null : Number(camp.radius_km),
    });

    return {
      camp: serializeCamp({
        ...updated,
        flyer_file_name: camp.flyer_file_name,
        flyer_mime_type: camp.flyer_mime_type,
      }),
      recipientCount,
      alreadyPublished: false,
    };
  });

  res.json(result);
}

export async function cancelCamp(req: AuthRequest, res: Response) {
  const campId = positiveId(req.params.id);
  const reason = req.body.reason !== undefined && req.body.reason !== null && String(req.body.reason).trim() !== ''
    ? text(req.body.reason, 'cancellation reason', 500)
    : 'Cancelled by organizing blood bank';

  const result = await transaction(async client => {
    const actor = await requirePrimaryBloodBankAdmin(client, req);
    const camp = (
      await client.query(
        `SELECT c.*, f.file_name AS flyer_file_name, f.mime_type AS flyer_mime_type
         FROM blood_camps c LEFT JOIN blood_camp_flyers f ON f.id = c.flyer_id
         WHERE c.id = $1 AND c.organization_id = $2 FOR UPDATE OF c`,
        [campId, actor.organizationId],
      )
    ).rows[0];
    if (!camp) throw new HttpError(404, 'Blood camp not found');
    if (camp.status === 'Cancelled') {
      return { camp: serializeCamp(camp), notifiedCount: 0, alreadyCancelled: true };
    }
    if (camp.status === 'Completed') {
      throw new HttpError(409, 'Completed blood camps cannot be cancelled');
    }

    let notifiedCount = 0;
    if (camp.status === 'Published') {
      const cancellationNotices = await client.query(
        `INSERT INTO notifications(blood_camp_id, donor_id, title, message, kind, category, dedupe_key)
         SELECT $1::integer, n.donor_id, 'Blood Donation Camp Cancelled',
                $2, 'blood_camp_cancelled', 'system',
                'camp-cancel:' || $1::text || ':' || n.donor_id::text
         FROM notifications n
         JOIN users u ON u.id = n.donor_id
         JOIN donor_profiles dp ON dp.user_id = n.donor_id
         WHERE n.blood_camp_id = $1
           AND n.kind = 'blood_camp'
           AND u.role = 'donor'
           AND u.status = 'active'
           AND dp.deleted_at IS NULL
           ${strictCampTargetingEnforced() ? 'AND NOT COALESCE(dp.is_simulated, false)' : ''}
         ON CONFLICT (blood_camp_id, donor_id, kind) WHERE blood_camp_id IS NOT NULL DO NOTHING
         RETURNING id`,
        [
          campId,
          `The blood donation camp "${camp.title}" scheduled for ${String(camp.event_date).slice(0, 10)} has been cancelled. Open BloodLink for details.`,
        ],
      );
      const noticeIds = cancellationNotices.rows.map(row => row.id as number);
      await queueNotificationPush(client, noticeIds);
      notifiedCount = noticeIds.length;
    }

    const updated = (
      await client.query(
        `UPDATE blood_camps
         SET status = 'Cancelled', cancelled_by = $1, cancelled_at = NOW(), cancellation_reason = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [actor.userId, reason, campId],
      )
    ).rows[0];

    await audit(client, req, 'BLOOD_CAMP_CANCELLED', 'blood_camp', campId, {
      reason,
      notifiedCount,
      previousStatus: camp.status,
    });

    return {
      camp: serializeCamp({
        ...updated,
        flyer_file_name: camp.flyer_file_name,
        flyer_mime_type: camp.flyer_mime_type,
      }),
      notifiedCount,
      alreadyCancelled: false,
    };
  });

  res.json(result);
}

export async function donorCampDetails(req: AuthRequest, res: Response) {
  const notificationId = positiveId(req.params.id);
  await markCompletedCamps(pool);

  const row = (
    await pool.query(
      `SELECT c.id, c.title, c.event_date, c.start_time, c.end_time, c.venue_name, c.venue_address,
              c.district, c.latitude, c.longitude, c.description, c.status, c.cancellation_reason,
              c.flyer_id, f.file_name AS flyer_file_name, f.mime_type AS flyer_mime_type,
              o.name AS organization_name, n.kind AS notification_kind
       FROM notifications n
       JOIN blood_camps c ON c.id = n.blood_camp_id
       JOIN organizations o ON o.id = c.organization_id
       LEFT JOIN blood_camp_flyers f ON f.id = c.flyer_id
       WHERE n.id = $1 AND n.donor_id = $2 AND n.blood_camp_id IS NOT NULL`,
      [notificationId, req.user!.id],
    )
  ).rows[0];

  if (!row) throw new HttpError(404, 'Blood camp notification not found');

  res.json({
    camp: {
      id: String(row.id),
      title: row.title,
      organizationName: row.organization_name,
      eventDate: String(row.event_date).slice(0, 10),
      startTime: String(row.start_time).slice(0, 5),
      endTime: String(row.end_time).slice(0, 5),
      venueName: row.venue_name,
      venueAddress: row.venue_address,
      district: row.district,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      description: row.description,
      status: row.status,
      cancellationReason: row.cancellation_reason || null,
      flyer: row.flyer_id
        ? {
            id: row.flyer_id,
            fileName: row.flyer_file_name,
            mimeType: row.flyer_mime_type,
          }
        : null,
    },
  });
}

export async function donorCampFlyerDownload(req: AuthRequest, res: Response) {
  const notificationId = positiveId(req.params.id);
  const row = (
    await pool.query(
      `SELECT f.file_name, f.mime_type, f.content
       FROM notifications n
       JOIN blood_camps c ON c.id = n.blood_camp_id
       JOIN blood_camp_flyers f ON f.id = c.flyer_id
       WHERE n.id = $1 AND n.donor_id = $2 AND n.blood_camp_id IS NOT NULL`,
      [notificationId, req.user!.id],
    )
  ).rows[0];

  if (!row) throw new HttpError(404, 'Camp flyer not found');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.attachment(row.file_name).type(row.mime_type).send(row.content);
}

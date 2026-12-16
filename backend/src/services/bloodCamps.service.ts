import { Pool, PoolClient } from 'pg';
import { AuthRequest } from '../middleware/auth.middleware';
import { DISTRICTS, text } from '../middleware/validation.middleware';
import { HttpError } from '../transaction';
import { COLOMBO_TIMEZONE, colomboToday, isValidCalendarDate } from '../utils/colomboDate';

export const CAMP_RADII = [5, 10, 20, 50] as const;
export type CampTargetingMode = 'district' | 'radius';

export interface ValidatedCampInput {
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueAddress: string;
  district: string;
  latitude: number;
  longitude: number;
  description: string;
  targetingMode: CampTargetingMode;
  targetDistrict: string | null;
  radiusKm: number | null;
  flyerId: string | null;
}

const UUID_V4_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function isValidUuidV4(value: unknown): value is string {
  return typeof value === 'string' && UUID_V4_RE.test(value);
}

function parseTime(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new HttpError(400, `${label} is required`);
  const trimmed = value.trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(trimmed);
  if (!match) throw new HttpError(400, `${label} must be a valid 24-hour time (HH:MM)`);
  return `${match[1]}:${match[2]}:${match[3] || '00'}`;
}

function parseCoord(value: unknown, label: string, min: number, max: number): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new HttpError(400, `${label} must be a valid Sri Lanka coordinate`);
  }
  return Number(num.toFixed(7));
}

export function validateCampInput(body: Record<string, unknown>): ValidatedCampInput {
  const title = text(body.title, 'camp title', 150);
  if (!isValidCalendarDate(body.eventDate)) {
    throw new HttpError(400, 'Event date must be a valid YYYY-MM-DD date');
  }
  const eventDate = body.eventDate;
  const startTime = parseTime(body.startTime, 'Starting time');
  const endTime = parseTime(body.endTime, 'Ending time');
  if (endTime <= startTime) {
    throw new HttpError(400, 'Ending time must be after starting time');
  }
  const venueName = text(body.venueName, 'venue name', 150);
  const venueAddress = text(body.venueAddress, 'venue address', 300);
  if (typeof body.district !== 'string' || !DISTRICTS.includes(body.district)) {
    throw new HttpError(400, 'Select a valid district');
  }
  const district = body.district;
  const latitude = parseCoord(body.latitude, 'Latitude', 5.5, 10.2);
  const longitude = parseCoord(body.longitude, 'Longitude', 79.2, 82.2);
  const description = text(body.description, 'short description', 500);

  const targetingMode = body.targetingMode;
  if (targetingMode !== 'district' && targetingMode !== 'radius') {
    throw new HttpError(400, 'Targeting mode must be district or radius');
  }

  let targetDistrict: string | null = null;
  let radiusKm: number | null = null;
  if (targetingMode === 'district') {
    if (typeof body.targetDistrict !== 'string' || !DISTRICTS.includes(body.targetDistrict)) {
      throw new HttpError(400, 'Select a valid target district');
    }
    targetDistrict = body.targetDistrict;
  } else {
    const parsedRadius = Number(body.radiusKm);
    if (!CAMP_RADII.includes(parsedRadius as (typeof CAMP_RADII)[number])) {
      throw new HttpError(400, 'Radius must be 5, 10, 20, or 50 km');
    }
    radiusKm = parsedRadius;
  }

  let flyerId: string | null = null;
  if (body.flyerId !== undefined && body.flyerId !== null && body.flyerId !== '') {
    if (!isValidUuidV4(body.flyerId)) {
      throw new HttpError(400, 'Invalid flyer attachment reference');
    }
    flyerId = body.flyerId;
  }

  return {
    title,
    eventDate,
    startTime,
    endTime,
    venueName,
    venueAddress,
    district,
    latitude,
    longitude,
    description,
    targetingMode,
    targetDistrict,
    radiusKm,
    flyerId,
  };
}

export function assertCampScheduleNotPast(eventDate: string, startTime: string, now: Date = new Date()) {
  const today = colomboToday(now);
  if (eventDate < today) {
    throw new HttpError(400, 'Event date cannot be in the past');
  }
  if (eventDate === today) {
    const currentColomboTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: COLOMBO_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now);
    if (startTime <= currentColomboTime) {
      throw new HttpError(400, 'Starting time must be in the future');
    }
  }
}

export async function requirePrimaryBloodBankAdmin(
  db: Pool | PoolClient,
  req: AuthRequest,
): Promise<{ userId: number; organizationId: number; organizationName: string }> {
  const row = (
    await db.query(
      `SELECT u.id AS user_id, u.role, u.status, u.is_bank_account,
              o.id AS org_id, o.name AS org_name, o.type AS org_type, o.is_active, o.verification_status
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
       WHERE u.id = $1`,
      [req.user!.id],
    )
  ).rows[0];
  if (
    !row ||
    row.role !== 'bloodbank_staff' ||
    row.status !== 'active' ||
    !row.is_bank_account ||
    row.org_type !== 'bloodbank' ||
    !row.is_active ||
    row.verification_status !== 'approved'
  ) {
    throw new HttpError(403, 'Only an active primary blood bank administrator can manage blood camps');
  }
  return {
    userId: Number(row.user_id),
    organizationId: Number(row.org_id),
    organizationName: String(row.org_name),
  };
}

export function strictCampTargetingEnforced(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.NODE_ENV === 'test' ||
    process.env.ENFORCE_CAMP_TARGETING === 'true'
  );
}

export function campEligibleDonorWhere(): string {
  const strict = strictCampTargetingEnforced();
  return `
  u.role = 'donor'
  AND u.status = 'active'
  AND dp.deleted_at IS NULL
  ${strict ? 'AND NOT COALESCE(dp.is_simulated, false)' : ''}
  ${strict ? 'AND dp.communications_consent = true' : ''}
  AND dp.data_processing_consent = true
  AND (
    ($1 = 'district' AND NULLIF(LOWER(BTRIM(dp.district)), '') = NULLIF(LOWER(BTRIM($2)), ''))
    OR (
      $1 = 'radius'
      AND dp.location_consent = true
      ${strict ? 'AND dp.home_location_confirmed_at IS NOT NULL' : ''}
      AND dp.location IS NOT NULL
      AND ST_DWithin(
        dp.location,
        ST_SetSRID(ST_MakePoint($4::double precision, $3::double precision), 4326)::geography,
        $5::double precision * 1000.0
      )
    )
  )
`;
}

export const CAMP_ELIGIBLE_DONOR_WHERE = campEligibleDonorWhere();

export async function countCampRecipients(
  db: Pool | PoolClient,
  target: {
    targetingMode: CampTargetingMode;
    targetDistrict: string | null;
    latitude: number;
    longitude: number;
    radiusKm: number | null;
  },
): Promise<number> {
  const row = (
    await db.query(
      `SELECT COUNT(*)::integer AS count
       FROM donor_profiles dp
       JOIN users u ON u.id = dp.user_id
       WHERE ${campEligibleDonorWhere()}`,
      [
        target.targetingMode,
        target.targetDistrict,
        target.latitude,
        target.longitude,
        target.radiusKm,
      ],
    )
  ).rows[0];
  return Number(row?.count || 0);
}

export async function markCompletedCamps(db: Pool | PoolClient): Promise<void> {
  await db.query(
    `UPDATE blood_camps
     SET status = 'Completed', updated_at = NOW()
     WHERE status = 'Published'
       AND ((event_date + end_time) AT TIME ZONE 'Asia/Colombo') <= NOW()`,
  );
}

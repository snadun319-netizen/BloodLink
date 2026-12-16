import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { pool } from '../db';
import { HttpError } from '../transaction';

export async function currentLocation(req: AuthRequest, res: Response) {
  if (req.method === 'GET') {
    const row = (await pool.query('SELECT consented, observed_at, expires_at FROM donor_current_locations WHERE donor_id=$1', [req.user!.id])).rows[0];
    return res.json({ consented: row?.consented === true, updatedAt: row?.observed_at || null, expiresAt: row?.expires_at || null });
  }
  const body = req.body || {};
  if (Object.keys(body).some(k => !['consented','latitude','longitude','accuracy','observedAt'].includes(k)) || typeof body.consented !== 'boolean') throw new HttpError(400, 'Choose whether to share your current location');
  const hasFix = body.latitude !== undefined;
  if (body.consented) {
    const donor=(await pool.query('SELECT 1 FROM donor_profiles WHERE user_id=$1 AND deleted_at IS NULL AND location_consent AND matching_consent AND data_processing_consent',[req.user!.id])).rowCount;
    if (!donor) throw new HttpError(409, 'Enable location, matching and data processing consent before sharing your position');
  }
  if (hasFix) {
    if (!body.consented || typeof body.latitude !== 'number' || !Number.isFinite(body.latitude) || Math.abs(body.latitude)>90
      || typeof body.longitude !== 'number' || !Number.isFinite(body.longitude) || Math.abs(body.longitude)>180
      || typeof body.accuracy !== 'number' || !Number.isFinite(body.accuracy) || body.accuracy<0 || body.accuracy>100
      || typeof body.observedAt !== 'string' || !Number.isFinite(Date.parse(body.observedAt))
      || Date.now()-Date.parse(body.observedAt)>30000 || Date.parse(body.observedAt)>Date.now()+5000) throw new HttpError(400, 'Get a fresh precise location and try again');
  } else if (['longitude','accuracy','observedAt'].some(k=>body[k]!==undefined)) throw new HttpError(400, 'Send a complete location');
  const raw = process.env.CURRENT_LOCATION_TTL_SECONDS || '600';
  const ttl = Number(raw);
  if (!Number.isInteger(ttl) || ttl<30 || ttl>1800) throw new Error('Invalid CURRENT_LOCATION_TTL_SECONDS');
  await pool.query(`INSERT INTO donor_current_locations(donor_id,consented,location,accuracy_m,observed_at,expires_at)
    SELECT $1::bigint,$2::boolean,CASE WHEN $3::float8 IS NOT NULL THEN ST_SetSRID(ST_MakePoint($4::float8,$3::float8),4326)::geography END,$5::float8,$6::timestamptz,
      CASE WHEN $6::timestamptz IS NOT NULL THEN $6::timestamptz + $7::integer * INTERVAL '1 second' END
    FROM donor_profiles WHERE user_id=$1::bigint AND deleted_at IS NULL
    ON CONFLICT(donor_id) DO UPDATE SET consented=excluded.consented,location=excluded.location,
      accuracy_m=excluded.accuracy_m,observed_at=excluded.observed_at,expires_at=excluded.expires_at`,
    [req.user!.id,body.consented,hasFix?body.latitude:null,hasFix?body.longitude:null,hasFix?body.accuracy:null,hasFix?body.observedAt:null,ttl]);
  return res.json({ saved: true });
}

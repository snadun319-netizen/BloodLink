import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { pool } from '../db';

// Public institution locations and stock only; donor coordinates remain on the server.
export async function getBloodBanks(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const donor = req.user?.id ? (await pool.query(
      'SELECT full_name, location FROM donor_profiles WHERE user_id = $1', [req.user.id],
    )).rows[0] : null;
    const donorLocation = donor?.location || null;
    const result = await pool.query(`
      SELECT o.id, o.name, o.type, o.district, o.address, o.contact_phone, o.department,
        o.latitude, o.longitude,
        CASE WHEN $1::geography IS NOT NULL AND o.location IS NOT NULL
          THEN ROUND((ST_Distance($1::geography, o.location) / 1000.0)::numeric, 1)::double precision
          ELSE NULL END AS distance_km,
        COALESCE((SELECT json_agg(json_build_object(
          'bloodGroup', s.blood_group, 'units', s.available_units,
          'status', s.status, 'updatedAt', s.updated_at
        ) ORDER BY s.blood_group) FROM blood_stocks s WHERE s.organization_id = o.id), '[]') AS stocks
      FROM organizations o
      WHERE o.verification_status = 'approved' AND o.is_active = true
      ORDER BY distance_km ASC NULLS LAST, o.name ASC
    `, [donorLocation]);
    const banks = result.rows.map(row => ({
      id: String(row.id), name: row.name, type: row.type, district: row.district,
      address: row.address, phone: row.contact_phone, department: row.department,
      latitude: row.latitude == null ? null : Number(row.latitude),
      longitude: row.longitude == null ? null : Number(row.longitude),
      distanceKm: row.distance_km == null ? null : Number(row.distance_km),
      stocks: row.stocks,
    }));
    const parts = String(donor?.full_name || '').trim().split(/\s+/).filter(Boolean);
    const donorInitials = parts.length ? (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() : 'D';
    res.json({ donorInitials, banks });
  } catch (error) { next(error); }
}

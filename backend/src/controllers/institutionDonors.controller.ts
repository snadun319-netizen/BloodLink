import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { BLOOD_GROUPS, optionalText, positiveId, sanitizePhone } from '../middleware/validation.middleware';
import { transaction, HttpError } from '../transaction';

export async function listInstitutionDonors(req: AuthRequest, res: Response) {
  const search = optionalText(req.query.search, 'search', 255);
  const group = optionalText(req.query.bloodGroup, 'blood group', 5);
  const status = optionalText(req.query.status, 'status', 20);
  const requestedPage = req.query.page === undefined ? 1 : positiveId(req.query.page);
  if (group && !BLOOD_GROUPS.includes(group)) throw new HttpError(400, 'Invalid blood group');
  if (status && !['active', 'suspended', 'pending'].includes(status)) throw new HttpError(400, 'Invalid status');
  // Only an exact public donor ID expands the blood bank's district scope.
  const idSearch = search.replace(/^#/, '');
  const exactId = /^[1-9]\d{0,9}$/.test(idSearch) && Number(idSearch) <= 2147483647 ? Number(idSearch) : null;
  const result = await transaction(async client => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    const actor = (await client.query(`SELECT u.is_bank_account, o.type FROM users u
      JOIN organizations o ON o.id = u.organization_id WHERE u.id = $1`, [req.user!.id])).rows[0];
    if (!actor) throw new HttpError(403, 'Institution account not found');
    const bloodBank = actor.type === 'bloodbank';
    const values = [req.user!.orgId, exactId, /^0\d{9}$/.test(search) ? sanitizePhone(search) : search, group, status];
    const scope = `FROM users u JOIN donor_profiles dp ON dp.user_id = u.id
      JOIN organizations site ON site.id = $1
      WHERE u.role = 'donor'
      AND ${bloodBank ? `(($2::integer IS NOT NULL AND u.id = $2) OR ($2::integer IS NULL
        AND NULLIF(LOWER(BTRIM(dp.district)), '') = NULLIF(LOWER(BTRIM(site.district)), '')))` : `EXISTS (SELECT 1 FROM donations d WHERE d.donor_id = u.id AND d.organization_id = $1)
        AND ($2::integer IS NULL OR u.id = $2)`}
      AND ($2::integer IS NOT NULL OR $3::text = '' OR STRPOS(LOWER(CONCAT_WS(' ', dp.full_name, u.email, dp.phone)), LOWER($3)) > 0)
      AND ($4::text = '' OR dp.blood_group = $4) AND ($5::text = '' OR u.status = $5)`;
    const total = Number((await client.query(`SELECT COUNT(*) AS total ${scope}`, values)).rows[0].total);
    const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / 20)));
    const donors = (await client.query(`SELECT u.id, COALESCE(NULLIF(dp.full_name, ''), 'Donor #' || u.id) AS full_name,
      u.email, dp.phone, dp.blood_group, dp.district, u.status,
      (SELECT COUNT(*)::integer FROM donations d WHERE d.donor_id = u.id AND d.organization_id = $1) AS donation_count,
      (SELECT MAX(donation_date) FROM donations d WHERE d.donor_id = u.id AND d.organization_id = $1) AS last_donation,
      NULLIF(LOWER(BTRIM(dp.district)), '') = NULLIF(LOWER(BTRIM(site.district)), '') AS in_district,
      EXISTS (SELECT 1 FROM donor_suspension_requests sr WHERE sr.donor_id = u.id AND sr.approval_status = 'Pending') AS suspension_pending,
      (SELECT approval_status FROM donor_suspension_requests sr WHERE sr.donor_id = u.id AND sr.organization_id = $1 ORDER BY sr.id DESC LIMIT 1) AS suspension_status,
      (SELECT review_reason FROM donor_suspension_requests sr WHERE sr.donor_id = u.id AND sr.organization_id = $1 ORDER BY sr.id DESC LIMIT 1) AS suspension_review_reason,
      u.status = 'active' AS can_send_alert ${scope}
      ORDER BY LOWER(COALESCE(dp.full_name, '')), u.id LIMIT 20 OFFSET $6`, [...values, (page - 1) * 20])).rows;
    return { donors: donors.map(donor => ({ ...donor,
      can_request_suspension: !!(bloodBank && actor.is_bank_account && donor.in_district && donor.status === 'active' && !donor.suspension_pending),
    })), total, page, can_manage: bloodBank && actor.is_bank_account };
  });
  res.json(result);
}


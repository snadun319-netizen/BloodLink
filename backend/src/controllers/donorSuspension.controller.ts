import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { optionalText, positiveId, text } from '../middleware/validation.middleware';
import { transaction, HttpError } from '../transaction';
import { audit } from '../services/coordination.service';
import { revokeAllUserTokens } from '../services/token.service';

const sameDistrict = (a: string | null, b: string | null) => !!a?.trim() && a.trim().toLowerCase() === b?.trim().toLowerCase();

export async function requestDonorSuspension(req: AuthRequest, res: Response) {
  const donorId = positiveId(req.params.id), reason = text(req.body.reason, 'reason', 500);
  const request = await transaction(async client => {
    const actor = (await client.query(`SELECT o.id, o.district FROM users u JOIN organizations o ON o.id = u.organization_id
      WHERE u.id = $1 AND u.role = 'bloodbank_staff' AND u.is_bank_account AND u.status = 'active'
        AND NOT u.must_change_password AND o.type = 'bloodbank' AND o.is_active AND o.verification_status = 'approved'
      FOR SHARE OF u, o`, [req.user!.id])).rows[0];
    if (!actor) throw new HttpError(403, 'Only the primary blood bank admin can request donor suspension');
    const donor = (await client.query(`SELECT u.status, dp.district FROM users u JOIN donor_profiles dp ON dp.user_id = u.id
      WHERE u.id = $1 AND u.role = 'donor' FOR UPDATE OF u, dp`, [donorId])).rows[0];
    if (!donor || !sameDistrict(donor.district, actor.district)) throw new HttpError(403, 'Suspension requests are limited to donors registered in your district');
    if (donor.status !== 'active') throw new HttpError(409, 'Only active donors can be submitted for suspension');
    if ((await client.query("SELECT id FROM donor_suspension_requests WHERE donor_id = $1 AND approval_status = 'Pending'", [donorId])).rowCount) {
      throw new HttpError(409, 'A suspension request is already awaiting super admin approval');
    }
    const row = (await client.query(`INSERT INTO donor_suspension_requests(donor_id, organization_id, requested_by, donor_district, reason)
      VALUES ($1, $2, $3, $4, $5) RETURNING *`, [donorId, actor.id, req.user!.id, donor.district.trim(), reason])).rows[0];
    await audit(client, req, 'DONOR_SUSPENSION_REQUESTED', 'donor_suspension_request', row.id, { donorId, organizationId: actor.id });
    return row;
  });
  res.status(201).json({ request });
}

export async function listDonorSuspensionRequests(req: AuthRequest, res: Response) {
  const approvalStatus = optionalText(req.query.approvalStatus, 'approval status', 20) || 'Pending';
  if (!['Pending', 'Approved', 'Rejected', 'All'].includes(approvalStatus)) throw new HttpError(400, 'Invalid approval status');
  const search = optionalText(req.query.search, 'search', 255);
  const requestedPage = req.query.page === undefined ? 1 : positiveId(req.query.page);
  const result = await transaction(async client => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    const from = `FROM donor_suspension_requests r JOIN users donor ON donor.id = r.donor_id
      JOIN donor_profiles dp ON dp.user_id = donor.id JOIN organizations o ON o.id = r.organization_id
      LEFT JOIN users sender ON sender.id = r.requested_by LEFT JOIN users reviewer ON reviewer.id = r.reviewed_by
      WHERE ($1::text = 'All' OR r.approval_status = $1)
        AND ($2::text = '' OR STRPOS(LOWER(CONCAT_WS(' ', dp.full_name, donor.email, donor.id::text, o.name, r.donor_district)), LOWER($2)) > 0)`;
    const values = [approvalStatus, search];
    const total = Number((await client.query(`SELECT COUNT(*) AS total ${from}`, values)).rows[0].total);
    const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / 20)));
    const requests = (await client.query(`SELECT r.*, dp.full_name, donor.email AS donor_email, donor.status AS donor_status,
      dp.district AS current_district, o.name AS organization_name, sender.email AS requested_by_email,
      reviewer.email AS reviewed_by_email ${from} ORDER BY r.id DESC LIMIT 20 OFFSET $3`, [...values, (page - 1) * 20])).rows;
    return { requests, total, page };
  });
  res.json(result);
}

export async function reviewDonorSuspension(req: AuthRequest, res: Response) {
  const id = positiveId(req.params.id), decision = req.body.decision;
  if (!['Approved', 'Rejected'].includes(decision)) throw new HttpError(400, 'Decision must be Approved or Rejected');
  const reviewReason = decision === 'Rejected' ? text(req.body.reason, 'reason', 2000) : optionalText(req.body.reason, 'reason', 2000);
  const request = await transaction(async client => {
    const existing = (await client.query('SELECT * FROM donor_suspension_requests WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!existing) throw new HttpError(404, 'Suspension request not found');
    if (existing.approval_status !== 'Pending') throw new HttpError(409, 'Only pending suspension requests can be reviewed');
    if (decision === 'Approved') {
      const donor = (await client.query(`SELECT u.status, dp.district FROM users u JOIN donor_profiles dp ON dp.user_id = u.id
        WHERE u.id = $1 AND u.role = 'donor' FOR UPDATE OF u, dp`, [existing.donor_id])).rows[0];
      const org = (await client.query('SELECT district, is_active, verification_status FROM organizations WHERE id = $1 FOR SHARE', [existing.organization_id])).rows[0];
      if (!donor || donor.status !== 'active') throw new HttpError(409, 'Donor is no longer active; reject this request instead');
      if (!org?.is_active || org.verification_status !== 'approved' || !sameDistrict(donor.district, org.district) || !sameDistrict(donor.district, existing.donor_district)) {
        throw new HttpError(409, 'The donor district or blood bank eligibility has changed; reject this request instead');
      }
      await client.query("UPDATE users SET status = 'suspended', updated_at = NOW() WHERE id = $1", [existing.donor_id]);
      await revokeAllUserTokens(existing.donor_id, client);
      await client.query(`UPDATE notifications SET closed_at = NOW() WHERE donor_id = $1 AND request_id IS NOT NULL AND closed_at IS NULL`, [existing.donor_id]);
      await client.query(`UPDATE push_delivery_jobs j SET status = 'cancelled', lease_until = NULL FROM notifications n
        WHERE j.notification_id = n.id AND n.donor_id = $1 AND j.status IN ('pending', 'processing')`, [existing.donor_id]);
    }
    const row = (await client.query(`UPDATE donor_suspension_requests SET approval_status = $2, reviewed_by = $3,
      reviewed_at = NOW(), review_reason = $4 WHERE id = $1 RETURNING *`, [id, decision, req.user!.id, reviewReason || null])).rows[0];
    await audit(client, req, 'DONOR_SUSPENSION_REVIEWED', 'donor_suspension_request', id, { donorId: existing.donor_id, decision });
    return row;
  });
  res.json({ request });
}

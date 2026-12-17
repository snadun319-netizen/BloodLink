import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { optionalText, positiveId, text } from '../middleware/validation.middleware';
import { transaction, HttpError } from '../transaction';
import { audit } from '../services/coordination.service';
import { revokeAllUserTokens } from '../services/token.service';

const sameDistrict = (a: string | null, b: string | null) => !!a?.trim() && a.trim().toLowerCase() === b?.trim().toLowerCase();

export async function setDonorStatus(req: AuthRequest, res: Response) {
  const donorId = positiveId(req.params.id);
  const nextStatus = req.body.status;
  if (nextStatus !== 'suspended' && nextStatus !== 'active') {
    throw new HttpError(400, 'Status must be suspended or active');
  }
  const reason = nextStatus === 'suspended'
    ? text(req.body.reason, 'reason', 500)
    : optionalText(req.body.reason, 'reason', 500);

  const updated = await transaction(async client => {
    const actor = (await client.query(`SELECT o.id, o.district FROM users u JOIN organizations o ON o.id = u.organization_id
      WHERE u.id = $1 AND u.role = 'bloodbank_staff' AND u.is_bank_account AND u.status = 'active'
        AND NOT u.must_change_password AND o.type = 'bloodbank' AND o.is_active AND o.verification_status = 'approved'
      FOR SHARE OF u, o`, [req.user!.id])).rows[0];
    if (!actor) throw new HttpError(403, 'Only the primary blood bank admin can manage donor status');

    const donor = (await client.query(`SELECT u.status, dp.district FROM users u JOIN donor_profiles dp ON dp.user_id = u.id
      WHERE u.id = $1 AND u.role = 'donor' FOR UPDATE OF u, dp`, [donorId])).rows[0];
    if (!donor || !sameDistrict(donor.district, actor.district)) {
      throw new HttpError(403, 'Donor suspension is limited to donors registered in your district');
    }
    if (donor.status === nextStatus) {
      throw new HttpError(409, nextStatus === 'suspended' ? 'Donor is already suspended' : 'Donor is already active');
    }

    await client.query('UPDATE users SET status = $2, updated_at = NOW() WHERE id = $1', [donorId, nextStatus]);
    if (nextStatus === 'suspended') {
      await revokeAllUserTokens(donorId, client);
      await client.query(`UPDATE notifications SET closed_at = NOW() WHERE donor_id = $1 AND request_id IS NOT NULL AND closed_at IS NULL`, [donorId]);
      await client.query(`UPDATE push_delivery_jobs j SET status = 'cancelled', lease_until = NULL FROM notifications n
        WHERE j.notification_id = n.id AND n.donor_id = $1 AND j.status IN ('pending', 'processing')`, [donorId]);
    }

    await audit(
      client,
      req,
      nextStatus === 'suspended' ? 'DONOR_SUSPENDED' : 'DONOR_ACTIVATED',
      'user',
      donorId,
      { organizationId: actor.id, ...(reason ? { reason } : {}) },
    );
    return { id: donorId, status: nextStatus };
  });

  res.json({ donor: updated });
}

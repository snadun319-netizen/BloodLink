import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { deleteDonorAccount, getDonorConsent, runRetentionCleanup, updateDonorConsent } from '../services/privacy.service';

export async function getMyConsent(req: AuthRequest, res: Response) {
  res.json(await getDonorConsent(req.user!.id));
}

export async function patchMyConsent(req: AuthRequest, res: Response) {
  res.json(await updateDonorConsent(req, req.body));
}

export async function deleteMyAccount(req: AuthRequest, res: Response) {
  const { password, reason } = req.body;
  res.json(await deleteDonorAccount(req, password, reason));
}

export async function triggerRetentionCleanup(req: AuthRequest, res: Response) {
  const dryRun = req.body?.dryRun === true;
  res.json(await runRetentionCleanup({ dryRun }));
}

import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { institutionOverview, listTeammates, createTeammate, setTeammateStatus, listStocks, updateStock } from '../controllers/operations.controller';
import { validateRouteIds } from '../middleware/validation.middleware';
import { listHealthAlerts, healthAlertRecipients, sendHealthAlert, updateHealthAlert, listHealthAlertEvents } from '../controllers/healthAlerts.controller';
import { listInstitutionDonors } from '../controllers/institutionDonors.controller';
import { requestDonorSuspension } from '../controllers/donorSuspension.controller';
import { donorVisitDetails, lookupVisitDonor, startDonorVisit, recordVisitOutcome } from '../controllers/donorVisits.controller';
import { uploadLimiter } from '../middleware/rateLimiter.middleware';
import {
  campFlyerUpload,
  cancelCamp,
  createCamp,
  downloadInstitutionCampFlyer,
  listCamps,
  previewCampRecipients,
  publishCamp,
  updateCamp,
  uploadCampFlyer,
} from '../controllers/bloodCamps.controller';

export const institutionRoutes = Router();
institutionRoutes.use(authenticate, requireRole('hospital_staff', 'bloodbank_staff'));
institutionRoutes.get('/overview', institutionOverview);
institutionRoutes.get('/donors', listInstitutionDonors);
institutionRoutes.post('/donors/lookup', lookupVisitDonor);
institutionRoutes.get('/donors/:id', validateRouteIds, donorVisitDetails);
institutionRoutes.post('/donors/:id/visits', validateRouteIds, startDonorVisit);
institutionRoutes.post('/donors/:id/visits/:visitId/outcome', validateRouteIds, recordVisitOutcome);
institutionRoutes.post('/donors/:id/suspension-requests', requireRole('bloodbank_staff'), validateRouteIds, requestDonorSuspension);
institutionRoutes.get('/health-alerts', listHealthAlerts);
institutionRoutes.get('/health-alerts/recipients', healthAlertRecipients);
institutionRoutes.post('/health-alerts', sendHealthAlert);
institutionRoutes.patch('/health-alerts/:id', validateRouteIds, updateHealthAlert);
institutionRoutes.get('/health-alerts/:id/events', validateRouteIds, listHealthAlertEvents);
institutionRoutes.get('/staff', listTeammates);
institutionRoutes.post('/staff', createTeammate);
institutionRoutes.patch('/staff/:id/status', validateRouteIds, setTeammateStatus);
institutionRoutes.get('/camps', requireRole('bloodbank_staff'), listCamps);
institutionRoutes.post('/camps/flyer', requireRole('bloodbank_staff'), uploadLimiter, campFlyerUpload, uploadCampFlyer);
institutionRoutes.get('/camps/flyer/:flyerId', requireRole('bloodbank_staff'), downloadInstitutionCampFlyer);
institutionRoutes.post('/camps/preview-recipients', requireRole('bloodbank_staff'), previewCampRecipients);
institutionRoutes.post('/camps', requireRole('bloodbank_staff'), createCamp);
institutionRoutes.patch('/camps/:id', requireRole('bloodbank_staff'), validateRouteIds, updateCamp);
institutionRoutes.post('/camps/:id/publish', requireRole('bloodbank_staff'), validateRouteIds, publishCamp);
institutionRoutes.post('/camps/:id/cancel', requireRole('bloodbank_staff'), validateRouteIds, cancelCamp);

export const stockRoutes = Router();
stockRoutes.use(authenticate, requireRole('hospital_staff', 'bloodbank_staff'));
stockRoutes.get('/', listStocks);
stockRoutes.put('/:bloodGroup', updateStock);

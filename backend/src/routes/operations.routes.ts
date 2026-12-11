import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { institutionOverview, listTeammates, createTeammate, setTeammateStatus, listStocks, updateStock } from '../controllers/operations.controller';
import { validateRouteIds } from '../middleware/validation.middleware';
import { listHealthAlerts, healthAlertRecipients, sendHealthAlert } from '../controllers/healthAlerts.controller';
import { listInstitutionDonors } from '../controllers/institutionDonors.controller';
import { requestDonorSuspension } from '../controllers/donorSuspension.controller';
import { donorVisitDetails, lookupVisitDonor, startDonorVisit, recordVisitOutcome } from '../controllers/donorVisits.controller';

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
institutionRoutes.get('/staff', listTeammates);
institutionRoutes.post('/staff', createTeammate);
institutionRoutes.patch('/staff/:id/status', validateRouteIds, setTeammateStatus);

export const stockRoutes = Router();
stockRoutes.use(authenticate, requireRole('hospital_staff', 'bloodbank_staff'));
stockRoutes.get('/', listStocks);
stockRoutes.put('/:bloodGroup', updateStock);

import { Router } from "express";
import { currentLocation } from '../controllers/currentLocation.controller';
import donorVerificationRoutes from "./donorVerification.routes";
import {
  getDonorHomeDashboard,
  getNearbyBloodRequests,
  getMyDonations,
  getMyProfile, updateMyProfile, setAvailability,
} from "../controllers/donor.controller";
import { getRequestsPageData, respondToAlert } from "../controllers/requests.controller";
import { getBloodBanks } from "../controllers/banks.controller";
import { authenticate, requireRole, optionalAuthenticate } from "../middleware/auth.middleware";
import { validateRouteIds } from "../middleware/validation.middleware";
import { documentUpload, uploadVerificationDocument, getDonationRecordLink } from "../controllers/documents.controller";
import { uploadLimiter } from "../middleware/rateLimiter.middleware";
import { deleteMyAccount, getMyConsent, patchMyConsent } from "../controllers/privacy.controller";
import { listDonorHealthAlerts, donorHealthAlertDetail, acknowledgeDonorHealthAlert } from '../controllers/healthAlerts.controller';

const router = Router();

router.get('/banks', optionalAuthenticate, getBloodBanks);

// Donor verification routes (/submit, /admin/pending, /admin/:id/approve, etc.)
router.use(donorVerificationRoutes);
router.use(authenticate, requireRole('donor'));
router.get('/me', getMyProfile);
router.get('/me/current-location', currentLocation);
router.patch('/me/current-location', currentLocation);
router.patch('/me', updateMyProfile);
router.patch('/me/availability', setAvailability);
router.get('/me/consent', getMyConsent);
router.patch('/me/consent', patchMyConsent);
router.post('/me/delete-account', deleteMyAccount);
router.post('/me/verification-documents', uploadLimiter, documentUpload, uploadVerificationDocument);
router.get('/me/donation-record', getDonationRecordLink);
router.get('/me/health-alerts', listDonorHealthAlerts);
router.get('/me/health-alerts/:id', validateRouteIds, donorHealthAlertDetail);
router.post('/me/health-alerts/:id/acknowledge', validateRouteIds, acknowledgeDonorHealthAlert);

// GET /api/donors/home - Personalized dashboard data (donor profile, emergency match, active requests)
router.get("/home", getDonorHomeDashboard);

// GET /api/donors/requests/me - Real requests page payload (alias for /api/requests/me)
router.get("/requests/me", getRequestsPageData);

// GET /api/donors/requests - Nearby active blood requests
router.get("/requests", getNearbyBloodRequests);

// POST /api/donors/requests/:id/respond - Donor responds to blood request (e.g. en_route)
router.post("/requests/:id/respond", validateRouteIds, respondToAlert);

// GET /api/donors/me/donations - Donation history of the donor
router.get("/me/donations", getMyDonations);

export default router;

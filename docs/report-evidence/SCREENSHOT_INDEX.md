# BloodLink Academic Project Report – Screenshot Index (SE5104)

This index catalogs all screenshots captured from the actual running **BloodLink** Mobile Application (Expo Web Preview at mobile viewport) and Web Dashboard (Super Administrator & Institution Portals) using synthetic, non-personal test fixtures.

> **Capture Transparency Note:** No Android emulator or physical iOS/Android device was attached during capture (`adb` unavailable). All 9 mobile screenshots (`MOB-01` through `MOB-09`) were captured from the actual React Native / Expo web export (`EXPO_PUBLIC_SHOW_SCREEN_PICKER=false`) rendered in headless Google Chrome at a `390 × 844` mobile viewport (`deviceScaleFactor: 2`, output `780 × 1688` px). All 14 web dashboard screenshots (`ADM-01`–`ADM-05`, `INS-01`–`INS-09`) were captured from the built React + Vite production bundle at `1440 × 1000` desktop viewport.

---

## 1. Donor Mobile Application Screenshots (`mobile/`)

| ID | Title | Application & Role | Screen Name | Filename | Resolution | Data Source | Capture Method | Suggested Report Section |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **MOB-01** | Donor Home Dashboard | Mobile App (Expo Web Preview) · Donor | `HomeScreen` | `screenshots/mobile/MOB-01-donor-home.png` | `780 × 1688` (`390×844` @ 2x) | Synthetic fixture | Headless Chrome (Expo Web) | Section 4.4 |
| **MOB-02** | Emergency Blood Requests | Mobile App (Expo Web Preview) · Donor | `RequestsScreen` (New Alerts) | `screenshots/mobile/MOB-02-blood-requests.png` | `780 × 1688` (`390×844` @ 2x) | Synthetic fixture | Headless Chrome (Expo Web) | Section 4.4 |
| **MOB-03** | Active Mission & Request Progress | Mobile App (Expo Web Preview) · Donor | `RequestsScreen` (Active Mission) | `screenshots/mobile/MOB-03-request-details.png` | `780 × 1688` (`390×844` @ 2x) | Synthetic fixture | Headless Chrome (Expo Web) | Section 4.4 |
| **MOB-04** | Nearby Blood Banks & Map | Mobile App (Expo Web Preview) · Donor | `BanksScreen` (`BloodBanksMap.web`) | `screenshots/mobile/MOB-04-nearby-blood-banks.png` | `780 × 1688` (`390×844` @ 2x) | Synthetic fixture + simulated Maps SDK | Headless Chrome (Expo Web) | Section 4.4 |
| **MOB-05** | Notification Inbox | Mobile App (Expo Web Preview) · Donor | `NotificationsScreen` | `screenshots/mobile/MOB-05-notifications.png` | `780 × 1688` (`390×844` @ 2x) | Synthetic fixture | Headless Chrome (Expo Web) | Section 4.4 |
| **MOB-06** | Detailed Confidential Health Alert | Mobile App (Expo Web Preview) · Donor | `HealthAlertDetailModal` | `screenshots/mobile/MOB-06-health-alert-details.png` | `780 × 1688` (`390×844` @ 2x) | Synthetic fictional health alert | Headless Chrome (Expo Web) | Section 4.4 |
| **MOB-07** | Donation History & Certificates | Mobile App (Expo Web Preview) · Donor | `HistoryScreen` | `screenshots/mobile/MOB-07-donation-history.png` | `780 × 1688` (`390×844` @ 2x) | Synthetic fixture | Headless Chrome (Expo Web) | Section 4.4 |
| **MOB-08** | Donor Profile & Eligibility | Mobile App (Expo Web Preview) · Donor | `ProfileScreen` | `screenshots/mobile/MOB-08-donor-profile.png` | `780 × 1688` (`390×844` @ 2x) | Synthetic fixture | Headless Chrome (Expo Web) | Section 4.4 |
| **MOB-09** | Edit Profile & Home Location | Mobile App (Expo Web Preview) · Donor | `EditProfileScreen` | `screenshots/mobile/MOB-09-home-location.png` | `780 × 1688` (`390×844` @ 2x) | Synthetic fixture | Headless Chrome (Expo Web) | Section 4.4 |

### Suggested Academic Captions (Mobile)
- **MOB-01**: *Figure 4.1: BloodLink donor mobile home dashboard (Expo web preview) showing donor eligibility status, donation statistics, and emergency blood request matching.*
- **MOB-02**: *Figure 4.2: BloodLink emergency blood requests feed (Expo web preview) displaying blood group, required units, distance, and response actions.*
- **MOB-03**: *Figure 4.3: BloodLink active donation mission view (Expo web preview) presenting dispatch progress, coordinator contact, directions, and fast-pass token.*
- **MOB-04**: *Figure 4.4: BloodLink nearby blood banks directory and map container (Expo web preview with simulated Maps SDK) showing district filtering and bank stock summaries.*
- **MOB-05**: *Figure 4.5: BloodLink donor notification inbox (Expo web preview) displaying categorized alerts, unread indicators, and generic confidential health-message previews.*
- **MOB-06**: *Figure 4.6: BloodLink detailed health alert modal (Expo web preview) presenting a synthetic screening follow-up notice, severity badge, recommended next steps, and clinical disclaimer.*
- **MOB-07**: *Figure 4.7: BloodLink donation history screen (Expo web preview) listing verified completed donations across participating institutions and certificate access.*
- **MOB-08**: *Figure 4.8: BloodLink donor profile screen (Expo web preview) showing verified blood group, Donor ID, foreground location preference, availability toggle, and donation summary.*
- **MOB-09**: *Figure 4.9: BloodLink profile editing and home location screen (Expo web preview) for updating donor contact details, district, and matching address.*

---

## 2. Super Administrator Dashboard Screenshots (`super-admin/`)

| ID | Title | Application & Role | Screen Name | Filename | Resolution | Data Source | Capture Method | Suggested Report Section |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ADM-01** | Super Admin Network Overview | Web Dashboard · Super Admin | `OverviewPage` | `screenshots/super-admin/ADM-01-admin-overview.png` | `1440 × 1000` | Synthetic network fixture (`network.ts`) | Headless Chrome (Vite Dist) | Section 4.4 |
| **ADM-02** | Blood Bank Management | Web Dashboard · Super Admin | `BloodBanksPage` | `screenshots/super-admin/ADM-02-blood-banks.png` | `1440 × 1000` | Synthetic network fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **ADM-03** | Blood Request Approvals | Web Dashboard · Super Admin | `RequestApprovalsPage` | `screenshots/super-admin/ADM-03-request-approvals.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **ADM-04** | Donor Suspension Approvals | Web Dashboard · Super Admin | `DonorSuspensionsPage` | `screenshots/super-admin/ADM-04-donor-suspensions.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **ADM-05** | Bank Account Management | Web Dashboard · Super Admin | `BankAccountsPage` | `screenshots/super-admin/ADM-05-bank-accounts.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |

### Suggested Academic Captions (Super Administrator)
- **ADM-01**: *Figure 4.10: BloodLink super administrator network overview showing registered blood banks, aggregate reported stock across eight blood groups, and active institutions.*
- **ADM-02**: *Figure 4.11: BloodLink super administrator blood bank management directory with district filters, status indicators, and CSV export.*
- **ADM-03**: *Figure 4.12: BloodLink super administrator blood request approval queue ensuring requests are reviewed before donor notification dispatch.*
- **ADM-04**: *Figure 4.13: BloodLink super administrator donor suspension review queue governing district-scoped suspension requests.*
- **ADM-05**: *Figure 4.14: BloodLink super administrator bank account management view linking primary blood bank credentials to approved institutions.*

---

## 3. Institution Portal Screenshots (`institution/`)

| ID | Title | Application & Role | Screen Name | Filename | Resolution | Data Source | Capture Method | Suggested Report Section |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **INS-01** | Institution Dashboard Overview | Web Dashboard · Blood Bank Admin | `BankOverview` | `screenshots/institution/INS-01-institution-overview.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **INS-02** | Blood Stock Management | Web Dashboard · Blood Bank Admin | `StockPage` | `screenshots/institution/INS-02-blood-stock.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **INS-03** | Blood Request Management | Web Dashboard · Blood Bank Admin | `RequestsPage` | `screenshots/institution/INS-03-blood-requests.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **INS-04** | Donor Management Directory | Web Dashboard · Blood Bank Admin | `DonorsPage` | `screenshots/institution/INS-04-donor-management.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **INS-05** | Donor Document Approvals | Web Dashboard · Blood Bank Admin | `DonorApprovalsPage` | `screenshots/institution/INS-05-donor-approvals.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **INS-06** | Donor Eligibility & Safety Review | Web Dashboard · Blood Bank Admin | `RequestDetailsModal` / `DonorReviewPanel` | `screenshots/institution/INS-06-donor-visit-review.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **INS-07** | Health Alert Management | Web Dashboard · Blood Bank Admin | `HealthAlertsPage` | `screenshots/institution/INS-07-health-alerts.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **INS-08** | Health Alert Detail & Audit Trail | Web Dashboard · Blood Bank Admin | `HealthAlertDetailModal` | `screenshots/institution/INS-08-health-alert-details.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |
| **INS-09** | Institution Team Management | Web Dashboard · Blood Bank Admin | `TeamPage` | `screenshots/institution/INS-09-team-management.png` | `1440 × 1000` | Synthetic fixture | Headless Chrome (Vite Dist) | Section 4.4 |

### Suggested Academic Captions (Institution Portal)
- **INS-01**: *Figure 4.15: BloodLink institution dashboard overview displaying blood stock summary, active requests, and quick request creation.*
- **INS-02**: *Figure 4.16: BloodLink blood stock management interface with Normal, Low, and Critical inventory thresholds across all eight blood groups.*
- **INS-03**: *Figure 4.17: BloodLink institution blood request register tracking approval status, collection progress, and accepted donors.*
- **INS-04**: *Figure 4.18: BloodLink institution donor directory supporting exact Donor ID/NIC lookup, visit management, and private health-alert dispatch.*
- **INS-05**: *Figure 4.19: BloodLink district donor document verification queue for reviewing submitted blood-group proof.*
- **INS-06**: *Figure 4.20: BloodLink donor eligibility and safety review panel integrated into request response approval, showing global completed donations and clinical safety summary.*
- **INS-07**: *Figure 4.21: BloodLink institution health alert management register tracking severity, screening status, donor acknowledgement, and active deferrals.*
- **INS-08**: *Figure 4.22: BloodLink health alert management modal displaying screening status, donor acknowledgement timestamp, follow-up notes, and append-only audit history.*
- **INS-09**: *Figure 4.23: BloodLink institution team management directory for provisioning and suspending staff accounts.*

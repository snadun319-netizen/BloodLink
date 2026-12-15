# BloodLink – Revised Security Assessment & Technical Verification Report

**Project:** BloodLink – Smart Blood Donation Coordination System  
**Context:** SE5104 Mini Project | Group 7 | Department of Software Engineering, Faculty of Computing, Sabaragamuwa University of Sri Lanka  
**Supersedes:** Initial Security Test Report (`docs/BloodLink_Security_Test_Report.docx`, dated August 31, 2026)  
**Status Legend:**
- **Implemented & Verified:** Implemented in source code and verified through automated tests or local execution.
- **Implemented (Requires External / Device Verification):** Implemented in source code/templates, but full end-to-end verification depends on external cloud, hosting, or physical-device configuration.
- **Partially Implemented / Requires Policy Approval:** Technical mechanism exists, but legal, clinical, or operational sign-off is still required.
- **Requires External Configuration:** Must be configured by the repository owner, database administrator, or infrastructure operator.

---

## 1. Executive Summary

This revised report updates the earlier August 31, 2026 security assessment to accurately reflect the current BloodLink codebase, database migrations, CI/CD checks, and automated security tests. Since the initial report, major security controls have been implemented across authentication, rate limiting, administrator Multi-Factor Authentication (MFA), ClamAV malware scanning, PostGIS geospatial privacy, Sri Lankan (`Asia/Colombo`) business-date consistency, personal-data lifecycle management, least-privilege database roles, and automated dependency auditing.

BloodLink is **not** claimed to be completely secure or penetration-tested. Several production controls—including live Firebase Cloud Messaging (FCM) delivery on physical devices, ClamAV daemon scanning in a containerized host, production TLS termination, GitHub owner-level repository security toggles, and legal/clinical retention sign-off—require external configuration or third-party validation before controlled public launch.

---

## 2. System Architecture and Security Boundaries

BloodLink consists of three application components backed by PostgreSQL + PostGIS:
1. **Donor Mobile App (`mobile-app/`)**: React Native `0.86.3` + Expo SDK `57` + TypeScript. Communicates with the REST API over HTTPS/HTTP (`EXPO_PUBLIC_API_URL`) and stores access/refresh tokens in platform-appropriate storage (`expo-secure-store` on native).
2. **Hospital, Blood Bank & Super Admin Web Dashboard (`web-dashboard/`)**: React + Vite + TypeScript. Serves separate super-admin and institution portals; uses `/api` reverse-proxy routing in development and expects HTTPS + reverse proxy or `VITE_API_URL` in production.
3. **Backend REST API (`backend/`)**: Node.js + Express + TypeScript (`src/app.ts`, `src/index.ts`). Enforces schema readiness (`migration_001`–`migration_023`), authentication, RBAC, rate limiting, audit logging, and PostGIS matching.

**Security Boundaries:**
- Public endpoints are limited to health checks (`/api/health`), donor/institution registration, login, OTP verification, and password recovery.
- Donor home coordinates (`latitude`, `longitude`, `home_location`) are private to the authenticated donor (`GET/PATCH /api/donors/me`) and server-side PostGIS matching; they are never exposed in public blood-bank directory responses (`GET /api/donors/banks`) or institution donor lookups.
- Verification documents are stored outside public web roots and served only through authenticated, role-checked endpoints after malware scanning.

---

## 3. Authentication Security

- **Password Hashing:** Argon2id (`backend/src/services/password.service.ts`) — **Implemented & Verified**.
- **JWT & Refresh Token Rotation:** Short-lived JWT access tokens paired with opaque refresh tokens stored as cryptographic hashes in `refresh_tokens` (`migration_002`). Refresh rotation coalesces concurrent refreshes and revokes sessions on reuse/logout/password change/suspension — **Implemented & Verified** (`npm run test:auth`).
- **Mandatory Administrator MFA:** TOTP-based RFC 6238 MFA (`otpauth` + `qrcode`, 6 digits, 30s period) is mandatory for `role = 'admin'` accounts (`migration_022`, `POST /api/auth/login` issues a 5-minute single-use `mfa_challenges` token instead of a privileged JWT). Includes 8 single-use SHA-256-hashed recovery codes, replay tracking (`mfa_last_used_step`), and audited resets — **Implemented & Verified** (`npm run test:security`).
- **Mandatory Password Change:** Admin-provisioned primary bank accounts (`must_change_password = true`) must replace temporary passwords via `POST /api/auth/change-password` — **Implemented & Verified**.

---

## 4. Authorization and Access Control

- **Role-Based Access Control (RBAC):** Enforced by `authenticate` and role-checking middleware (`backend/src/middleware/auth.middleware.ts`) across `donor`, `bloodbank`, `hospital`, and `admin` roles, plus `is_active` and `approval_status` checks — **Implemented & Verified**.
- **District & Institution Scoping:**
  - Blood-group document reviews are scoped to the primary blood bank admin in the donor's registered district.
  - Exact donor ID/NIC lookup (`POST /api/institution/donors/lookup`) is permitted for blood banks, but cross-district lookup does **not** authorize donor suspension requests (`POST /api/institution/donors/:id/suspension-requests` enforces same-district scope on the server).
  - Suspension requests leave the donor active until super-admin approval (`PATCH /api/admin/donor-suspensions/:id/review`), which revokes sessions and cancels queued pushes transactionally.
  - Private health messages are visible only to the sending institution and recipient donor.

---

## 5. Password and Session Security

- Strong password validation is enforced on registration, admin staff provisioning, password reset, and password change.
- Session revocation increments `session_version` / revokes active refresh tokens on logout, password reset, password change, institution suspension, donor suspension, donor deletion, and admin MFA reset — **Implemented & Verified**.
- Profile sign-out in `mobile-app` uses a cross-platform React Native `Modal` (compatible with both native and browser preview) and clears local tokens before navigation without blocking on network revocation — **Implemented & Verified**.

---

## 6. OTP and Account Recovery

- Registration and password recovery OTPs are generated server-side, stored as cryptographic hashes with expiration timestamps (`migration_002`), and enforced as single-use proofs — **Implemented & Verified**.
- **Rate Limiting & Lockout Correction (updating August 31, 2026 report):** The earlier report stated that login and OTP rate limiting were not yet implemented. The current codebase implements seven dedicated middleware limiters (`backend/src/middleware/rateLimit.middleware.ts`), login/OTP attempt lockouts, and resend cooldowns. These are active in `NODE_ENV=production` and `NODE_ENV=test` (and opt-in locally via `RATE_LIMITS_ENABLED=true`), while bypassed by default in local development for QA convenience — **Implemented & Verified** (`npm run test:rate-limits`).

---

## 7. API Security

- **Input Validation & Parameterized SQL:** All database queries use parameterized `pg` queries; request bodies validate blood groups, coordinates, pagination, and UUID operation keys (`migration_015` optimistic locking).
- **HTTP Security Headers & TLS Enforcement:** `backend/src/app.ts` and `deploy/nginx/bloodlink.conf` support `TRUST_PROXY`, `ENFORCE_HTTPS=true`, `ENABLE_HSTS=true` (when domain/TLS are ready), and `DATABASE_SSL=true` — **Implemented (Requires External Deployment Configuration)**.
- **CORS & Error Handling:** Product errors return clean messages without stack traces, raw SQL codes, or gateway HTML.

---

## 8. Database Security

- **Schema & Migrations:** 23 ordered migrations (`database/migration_001_*.sql` through `migration_023_*.sql`) serialized with PostgreSQL advisory locks and checksum verification (`schema_migrations`).
- **Least-Privilege Roles:** `database/roles_and_permissions.sql` defines separate `bloodlink_migrator` (DDL/migrations), `bloodlink_app` (runtime DML only; no superuser, no `CREATEDB`, no role management), and `bloodlink_backup` (read-only `pg_dump`) roles — **Implemented (Requires DBA Execution on Production Host)**.
- **Encrypted Backups & Restore:** `deploy/scripts/backup_database.sh` and `backup_database.ps1` perform AES-256-CBC encrypted `pg_dump` backups with webhook failure alerts — **Implemented (Requires Production Backup Storage & Scheduled Execution)**.

---

## 9. File-Upload and Malware Protection

- **ClamAV Integration (`backend/src/services/documentScan.service.ts`):** Streams uploaded donor verification documents via `zINSTREAM` without writing public temporary files.
- **Fail-Closed Production Policy:** When `NODE_ENV=production` or `CLAMAV_REQUIRED=true`, missing `CLAMAV_HOST`, timeouts (`CLAMAV_TIMEOUT_MS`), malformed responses, oversized uploads (`CLAMAV_MAX_BYTES`), and infected files (tested with harmless EICAR signatures) are rejected. Administrators cannot approve any document whose `scan_status` is not `'clean'` — **Implemented & Verified (with simulated/local ClamAV socket tests; live container deployment in `deploy/docker-compose.clamav.yml` requires production host verification)**.

---

## 10. FCM Notification Security

- **Backend Delivery:** Uses Firebase HTTP v1 API via Google Authentication (`backend/src/services/notifications.service.ts`), storing device tokens in `notification_devices` (`POST/DELETE /api/notifications/devices`). Queued pushes for dismissed notifications (`migration_016`) or suspended/deleted accounts are cancelled.
- **Mobile Integration:** `mobile-app/src/services/pushNotifications.ts` handles native permission requests, Android channels, genuine FCM registration tokens (`@react-native-firebase/messaging`), token refresh, foreground/background tap routing, and logout cleanup (`pushNotifications.web.ts` provides a safe browser stub).
- **Privacy:** Notification previews and push payloads omit donor coordinates, NICs, and private health details.
- **Verification Status:** Automated adapter tests (`npm run test:fcm`) verify token registration, refresh, and logout cleanup with synthetic tokens; **real device push delivery requires a custom native build with valid Firebase credentials (`google-services.json` / `GoogleService-Info.plist`) and physical device testing** — **Implemented (Requires External Firebase Config & Physical Device Testing)**.

---

## 11. PostGIS and Location Privacy

- **Spatial Matching (`migration_019_postgis_matching.sql`):** Enables `postgis`, adds `geography(Point, 4326)` columns with triggers and GiST spatial indexes on donor matching locations and institutions, and replaces the legacy `donor_bank_distances` table in runtime matching (`matchedRequests`, `dispatchMatches`, `assertRequestMatch`, `requestCoverage`) using `ST_DWithin` (metres) and `ST_Distance` (km) — **Implemented & Verified** (`npm run test:postgis`, `npm run test:matching` against PostgreSQL 18 + PostGIS 3.7.0).
- **Privacy:** Donor coordinates are never returned to other donors, public endpoints, or hospital directory listings. Home address/pin updates require explicit user confirmation (`homeLocationConfirmed: true`, `migration_017`).

---

## 12. Audit Logging

- Privileged actions—including login, MFA enrollment/verification/reset, institution creation/suspension, staff provisioning, donor blood-group review, donor suspension requests/reviews, notification clearing, visit state transitions (`migration_015`), and data deletion requests—are recorded in transactional audit tables — **Implemented & Verified**.

---

## 13. Personal-Data Protection (Sri Lanka PDPA Context)

- **Data Inventory & Retention Policy (`migration_023`, `docs/DATA_RETENTION_POLICY.md`):** Documents personal-data categories, retention rules, and automated cleanup jobs (supporting `--dry-run` and non-overlapping execution) for expired OTPs, reset tokens, sessions, and unverified/inactive records — **Implemented & Verified (Retention periods marked for institutional/legal approval)**.
- **Donor Account Deletion & Consent Management:** Donors can submit identity-verified deletion requests that revoke sessions, invalidate FCM devices, prevent future notifications, and delete/anonymize eligible fields while retaining clinically/legally required donation audit records under policy. Consent flags/versions/timestamps are tracked and enforced during matching — **Implemented & Verified** (`npm run test:security`).
- **Backup Consistency:** Deleting a live account does not immediately erase historical encrypted backups; backup restoration procedures document reapplying deletion logs after restore.

---

## 14. Automated Security & Quality Testing

Automated verification across the repository includes:
- **Backend:** `npm run type-check`, `npm test` (including disposable PostGIS `test:postgis`, `test:matching`, `test:auth`, `test:rate-limits`, `test:timezone`, `test:push`), `npm run test:security` (ClamAV fail-closed/EICAR, Admin MFA & recovery codes, PDPA deletion & consent, retention cleanup), and `npm run build`.
- **Mobile App:** `npm run lint` (ESLint `eslint-config-expo/flat`), `npm run format:check` (Prettier), `npm run type-check`, `npm test` / `npm run test:coverage` (Node test runner covering auth, requests, FCM lifecycle, `Asia/Colombo` timezone & eligibility, profile, activity, maps, PDF, UI, sign-out), and `npm run build:check` (Expo web bundle).
- **Web Dashboard:** `npm run lint`, `npm test` (Vitest), and `npm run build`.
- **CI/CD (`.github/workflows/ci.yml` & `.github/dependabot.yml`):** Least-privilege (`contents: read`) GitHub Actions workflow with disposable `postgis/postgis:16-3.4` database service and production `npm audit` checks.

---

## 15. Identified Vulnerabilities & Dependency Advisories

1. **Transitive `mobile-app` npm Advisories:** `npm audit --omit=dev` reports transitive `high`/`moderate` advisories under `firebase` (`@grpc/grpc-js`) and `expo` (`minimatch`) whose automated remediation (`npm audit fix --force`) would downgrade Expo SDK 57 to Expo 52. No `critical` advisories are present; CI enforces `--audit-level=critical` on `mobile-app` and `--audit-level=high` on `backend` and `web-dashboard`.
2. **External Configuration Gaps:** Unconfigured production TLS certificates, ClamAV container host, Firebase project credentials, or GitHub Advanced Security/Push Protection leave those specific production layers unverified until deployment.
3. **Clinical Eligibility Policy:** Backend defaults to `DONATION_INTERVAL_MONTHS=4` in `Asia/Colombo` (`docs/release-integration.md`); final clinical sign-off from qualified NBTS/blood-bank personnel is still required before clinical production use.

---

## 16. Mitigation Recommendations

1. Enable **Dependency Graph**, **Dependabot Alerts & Security Updates**, **Secret Scanning**, and **Push Protection** in GitHub Repository Settings (requires repository owner permissions).
2. Configure `main` branch protection requiring `Backend Checks`, `Web Dashboard Checks`, and `Mobile App Checks` to pass before merge.
3. Provision production PostgreSQL using `database/roles_and_permissions.sql`, enable `DATABASE_SSL=true`, deploy `deploy/docker-compose.clamav.yml`, and verify `deploy/nginx/bloodlink.conf` TLS + HSTS before launch.
4. Complete physical Android/iOS device testing of custom native FCM builds using real Firebase credentials (never committed to Git).
5. Obtain legal/DPO approval for PDPA retention durations and clinical sign-off for NBTS donation intervals.

---

## 17. Remaining Limitations

- Automated tests use synthetic fixtures, simulated Maps/FCM adapters, and disposable local/CI databases; they do not replace a third-party penetration test, physical-device push validation, or production load testing.
- Expo Go and browser previews cannot verify native `@react-native-firebase/messaging` token delivery.
- GitHub Actions checks must execute on GitHub-hosted runners after push to confirm remote CI status.

---

## 18. Final Security Assessment

BloodLink has progressed from an early prototype with missing rate limiting and unverified matching/scanning paths to a well-structured system with verified server-side authentication, Argon2id hashing, refresh-token rotation, mandatory admin MFA, fail-closed ClamAV integration, PostGIS spatial privacy, `Asia/Colombo` date consistency, PDPA deletion/consent workflows, and real automated CI/CD checks. Subject to completing the external infrastructure, Firebase physical-device, GitHub owner-setting, and clinical/legal sign-off items in Sections 15–17, the application architecture is suitable for controlled staging and pre-production validation.

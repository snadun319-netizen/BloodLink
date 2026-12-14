# BloodLink Personal-Data Retention and Privacy Policy

> **Legal Notice:** This document describes technical retention, consent, and deletion mechanisms implemented in BloodLink. Sri Lanka's Personal Data Protection Act (PDPA, Act No. 9 of 2022) and National Blood Transfusion Service (NBTS) clinical record-keeping rules require formal legal and clinical sign-off before production enforcement.

## 1. Personal-Data Inventory

| Data Category | Storage Location | Purpose | Access | Retention / Deletion Method | Approval Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Donor identity & contact (`full_name`, `email`, `phone`, `nic`, `date_of_birth`) | `users`, `donor_profiles` | Account authentication, donor identification at blood banks | Donor (self), verified blood bank staff (exact NIC lookup) | Anonymized (`Deleted Donor`, `deleted-donor-<id>@anonymized.invalid`, PII nulled) on account deletion | Operational default; legal sign-off recommended |
| Home address & coordinates (`address`, `city`, `province`, `latitude`, `longitude`, `location`) | `donor_profiles` | Radius-based blood request matching via PostGIS | Donor (self) & server-side matching only (never public) | Immediately cleared on account deletion or location consent withdrawal | Operational default |
| Blood group & verification documents | `donor_profiles`, `verification_documents`, `donor_verifications` | Clinical blood-group matching & staff review | Donor (self), district blood bank primary admin | Rejected documents purged after `RETENTION_REJECTED_DOC_DAYS` (default 30d); all owned docs deleted on account deletion | **Requires NBTS / clinical approval** |
| Donation history & visits (`donations`, `donor_visits`, `donor_visit_events`) | `donations`, `donor_visits` | Medical safety interval tracking & clinical traceability | Donor (self), issuing institution, platform audit | **Retained** on donor deletion (linked to anonymized donor ID) for clinical traceability | **Requires NBTS / legal approval** |
| OTP & password reset tokens | `otp_challenges`, `password_reset_tokens` | Account verification & recovery | Backend auth service only | Purged automatically after `RETENTION_OTP_HOURS` / `RETENTION_RESET_HOURS` (24h) | Operational |
| Sessions & MFA challenges | `refresh_tokens`, `mfa_challenges`, `admin_mfa_recovery_codes` | Session continuity & admin MFA | Backend auth service only | Revoked/expired sessions purged after `RETENTION_SESSION_DAYS` (30d); all revoked immediately on deletion | Operational |
| Push device tokens & notifications | `push_devices`, `notifications`, `push_delivery_jobs` | FCM delivery & donor inbox | Donor (self), notification worker | `push_devices` deleted on logout/deletion; completed push jobs purged after `RETENTION_PUSH_JOB_DAYS` (30d) | Operational |
| Audit logs | `audit_logs` | Security & regulatory accountability | Super admin | Retained without mutable deletion; contains actor IDs & action codes, not raw NICs/passwords | **Requires legal approval** |

## 2. Granular Consent Management

- Endpoints: `GET /api/donors/me/consent`, `PATCH /api/donors/me/consent`.
- Consent flags stored on `donor_profiles` alongside `consent_version` (`2026-12-v1`) and `consent_recorded_at`:
  - `locationConsent`: disables spatial matching when withdrawn.
  - `matchingConsent`: marks `consent_status = 'withdrawn'` and pauses availability when withdrawn.
  - `emergencyNotificationsConsent`: suppresses emergency push dispatch when withdrawn.
  - `communicationsConsent`: controls optional communications.
  - `dataProcessingConsent`: withdraws matching & availability when withdrawn.

## 3. Donor Account Deletion Workflow

- Endpoint: `POST /api/donors/me/delete-account` (authenticated donor + current password verification).
- Recorded in `donor_deletion_requests` with `deleted_records_summary` and `retained_records_summary`.
- Anonymizes `users.email` & `donor_profiles` PII, deletes `verification_documents` & `push_devices`, cancels pending push jobs, revokes all `refresh_tokens`, increments `token_version`, and sets `users.status = 'suspended'`.

## 4. Automated Retention Cleanup & Backup Consistency

- Scheduled hourly in `startNotificationWorker()` via `runRetentionCleanup({ dryRun: false })` (protected by PostgreSQL advisory lock `178442399`) and invokable on demand by super admins via `POST /api/admin/retention/cleanup` (`{ dryRun: true | false }`).
- **Backups**: Encrypted backups expire after `BACKUP_RETENTION_DAYS` (default 30 days). Deletion requests are **not** retroactively edited inside immutable backups; if an older backup must be restored for disaster recovery, administrators must re-apply `donor_deletion_requests` / run deletion reconciliation before reopening public traffic.

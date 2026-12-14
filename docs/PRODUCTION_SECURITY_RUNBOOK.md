# BloodLink Production Security & Infrastructure Runbook

## 1. ClamAV Malware Scanning (Task 1)

- Deployment manifest: [deploy/docker-compose.clamav.yml](file:///D:/Programming/Github/BloodLink/deploy/docker-compose.clamav.yml) (`clamav/clamav:stable`, bound to `127.0.0.1:3310` on an internal network, persistent `clamav_db` volume, automatic `freshclam` updates, 2 GB memory cap, health check).
- Backend behavior (`backend/src/services/documentScan.service.ts`):
  - Streams uploads via `zINSTREAM` (no temporary files or public URLs).
  - Fail-closed when `NODE_ENV=production` or `CLAMAV_REQUIRED=true`: rejects missing `CLAMAV_HOST`, timeouts (`CLAMAV_TIMEOUT_MS`), malformed responses, oversized uploads (`CLAMAV_MAX_BYTES`), and infected files (EICAR / malware).
  - `verification_documents.scan_status` must equal `'clean'` before blood-bank or admin approval succeeds.
  - `/api/health` reports `{ status: "ok", scanner: "ok" | "disabled" | "unavailable" }`.

## 2. GitHub Security Settings (Task 2)

- Automated configuration added: [.github/dependabot.yml](file:///D:/Programming/Github/BloodLink/.github/dependabot.yml) (weekly npm updates for `/backend`, `/mobile-app`, `/web-dashboard`, plus `github-actions`, grouping minor/patch and ignoring breaking major bumps) and hardened [.github/workflows/ci.yml](file:///D:/Programming/Github/BloodLink/.github/workflows/ci.yml) (`contents: read` least-privilege permissions, `postgis/postgis:16-3.4` service, `npm ci`, and `npm audit --omit=dev --audit-level=high`).
- **Actions requiring GitHub Repository Owner permissions** (under **Settings → Code security and analysis**):
  1. Enable **Dependency graph**.
  2. Enable **Dependabot alerts** and **Dependabot security updates**.
  3. Enable **Secret scanning** and **Push protection** (requires public repo or GitHub Advanced Security for private repos).

## 3. Mandatory Administrator MFA (Task 3)

- Standard RFC 6238 TOTP (`otpauth` + `qrcode`, 6 digits, 30s period) is mandatory for all `role = 'admin'` accounts.
- Password-only `POST /api/auth/login` never returns JWTs for `admin` accounts; it issues a 5-minute single-use `mfa_challenges` token (`enroll` on first login with QR code, or `login` thereafter).
- 8 random single-use recovery codes are generated at enrollment (`SHA-256` hashes stored in `admin_mfa_recovery_codes`).
- Replay prevention tracks `mfa_last_used_step` on `users`. Recovery-code resets (`POST /api/auth/mfa/reset`) revoke all active sessions and force fresh TOTP enrollment.

## 4. Production TLS, PostgreSQL Roles & Backups (Task 5)

- **TLS & HTTPS**:
  - Reverse-proxy template: [deploy/nginx/bloodlink.conf](file:///D:/Programming/Github/BloodLink/deploy/nginx/bloodlink.conf) (TLS 1.2/1.3, Let's Encrypt certbot paths, HTTP→HTTPS 301 redirect, security headers).
  - Express settings: `TRUST_PROXY`, `ENFORCE_HTTPS=true`, `ENABLE_HSTS=true` (enable only after verifying domain + HTTPS + certificate renewal), and `DATABASE_SSL=true`.
- **PostgreSQL Least-Privilege Roles**:
  - Role/grant script: [database/roles_and_permissions.sql](file:///D:/Programming/Github/BloodLink/database/roles_and_permissions.sql) separates `bloodlink_migrator` (migrations only), `bloodlink_app` (runtime DML only, no DDL/superuser/CREATEDB), and `bloodlink_backup` (read-only `pg_dump`).
- **Automated Encrypted Backups & Recovery Targets**:
  - Scripts: [deploy/scripts/backup_database.sh](file:///D:/Programming/Github/BloodLink/deploy/scripts/backup_database.sh) (Linux cron + `openssl enc -aes-256-cbc -pbkdf2` + webhook alert) and [deploy/scripts/backup_database.ps1](file:///D:/Programming/Github/BloodLink/deploy/scripts/backup_database.ps1) (Windows).
  - Recommended baseline targets for single-node PostgreSQL with daily automated backups (adjust per hosting SLA): **RPO = 24 hours** (with daily `pg_dump`, or ≤15 min if WAL archiving is enabled by managed Postgres), **RTO = 1–2 hours** for full `pg_restore` + smoke verification.

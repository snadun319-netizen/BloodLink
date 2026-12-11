# Backend API (Node.js + Express + TypeScript)

Use Node.js 20.13+ and PostgreSQL 15+. Copy `.env.example` to `.env`, configure the database,
and generate two independent JWT secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
JWT secrets must be different, at least 32 characters long, and must not use example placeholders.

```sh
npm ci
npm run db:init     # empty database only
# OR npm run migrate for an existing database
npm run dev
```

For local testing, `NODE_ENV=development` and `EMAIL_TRANSPORT=console` print OTP emails to
the server terminal. OTPs are never returned by the HTTP API. For actual delivery, remove
`EMAIL_TRANSPORT=console` and set `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, and, if required,
`SMTP_USER` and `SMTP_PASS`. Port 465 uses TLS; other ports require STARTTLS. Production
startup fails if email transport is missing or configured as console.

Registration currently verifies the recovery **email**. The mobile app collects both
email and mobile number in Personal Details, then sends an email code automatically
when the verification step opens. The mobile number is saved but remains unverified;
SMS delivery and phone OTP verification are deferred until an SMS provider is added.
No SMS provider is configured and signup currently requires only email OTP.

The registration API flow is:

1. `POST /api/auth/send-otp` with `{ "identifier": "donor@example.com", "type": "email" }`.
2. `POST /api/auth/verify-otp` with the same identifier/type and the six-digit `otp`.
   Keep the returned opaque `registrationToken` in memory.
3. `POST /api/auth/register` with `email`, `password`, `fullName`, `phone`, `nic`,
   `bloodGroup`, and `registrationToken`. Optional `dob` uses `YYYY-MM-DD`.
   Optional `documentUrl` references an actual HTTPS document or managed upload path.
   The proof expires in 15 minutes, is tied to the email, and is consumed once.
   Omitting a document leaves the blood group unverified and creates no review request.

Passwords require 8–128 characters, uppercase and lowercase letters, a number, and a
special character. Login accepts `email`, `phone`, or a generic `identifier`, plus
`password`. Sri Lankan local phone numbers normalize to `+94`. Five incorrect logins
lock an account for 30 minutes; the attempt window resets after lockout expiry.

Password recovery:

1. `POST /api/auth/forgot-password` with `email`. The generic response is the same for
   known and unknown accounts. Email delivery is queued durably in PostgreSQL; the
   server worker sends the OTP without SMTP latency affecting the public response.
2. `POST /api/auth/verify-reset-otp` with `email` and `otp`; save the opaque `resetToken`.
3. `POST /api/auth/reset-password` with `resetToken`, `password`, optional `email`, and
   optional `confirmPassword`. Numeric reset IDs are rejected. Successful resets
   consume proof atomically, reset lockout counters, and revoke all access/refresh sessions.

Delivery jobs retry up to three times, one minute apart. A two-minute lease recovers jobs
after a worker crash. Monitor jobs with `status = 'failed'`; no plaintext OTP is stored
in the queue. The worker also cleans expired auth records every minute. If embedding
`createApp()` in another process, start and stop `startPasswordResetWorker()` explicitly.

Refresh tokens rotate once per use. Reusing a rotated token revokes its entire session
family. Logout invalidates the session's access and refresh tokens. Authentication
checks current database roles, account status, organization approval/type, token version,
and session state. Clients must coalesce simultaneous refresh requests.

Set `CORS_ORIGINS` to the permitted web origins and `TRUST_PROXY` to actual proxy
IPs/CIDRs only. IP limiters use memory and apply to one process; multi-instance
deployments need a shared rate-limit store or an ingress limiter. Database lockout,
OTP limits, cooldowns, and proof consumption apply across processes.

```sh
npm run type-check
npm test
npm run build
npm start
```

Tests use `TEST_DATABASE_URL` (or a localhost `DATABASE_URL`) with CREATEDB permission.
They create randomly named disposable databases and remove them in `finally`; they do
not run test cases against existing application tables. HTTP, PostgreSQL, transactions,
password hashing, JWTs, and middleware are real; only email delivery is captured. Seven
additional tests exercise the actual mobile API module with mocked network responses.
CI provisions PostgreSQL automatically. SMTP inbox delivery and device UI testing require
their actual external environments.

`npm run seed` requires explicit `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD`; it preserves
existing passwords and never logs credentials. `SEED_DEMO_DATA=true` works only with
`NODE_ENV=development` and creates demo accounts with random unknown passwords.

Run `npm run seed:stocks` with `NODE_ENV=development` to fill missing inventory
records at every existing blood bank with sample quantities for all eight blood
groups. Each empty bank receives four safe (`Normal`, 10+ units), two low (3–9
units), and two critical (0–2 units) groups, with quantities and shortages varying
by bank. Existing stock records are preserved, so rerunning is safe. These are
synthetic development quantities, not measured clinical inventory; this command
is separate from migrations and bank onboarding and refuses other environments.

`npm run seed:donors` requires `NODE_ENV=development`, a migrated database and a
strong `TEST_DONOR_PASSWORD`. It creates 14 simulated donors near each existing
blood bank: one eligible donor per blood group and six O+ exclusion cases. The
current six-bank setup therefore gets 84 new accounts. It also completes existing
explicitly simulated donor profiles, preserving their passwords, blood groups,
districts and any existing contact/location details. Real donor profiles are untouched.
Optional residential addresses are stored by `migration_012_donor_address.sql`;
the private donor profile API also returns city, province and address.

| Account suffix | State | Expected request behavior |
| --- | --- | --- |
| `eligible.apos`, `eligible.aneg`, `eligible.bpos`, `eligible.bneg`, `eligible.abpos`, `eligible.abneg`, `eligible.opos`, `eligible.oneg` | Active, verified, available, consented, donation interval passed | Matching blood group within request radius |
| `unavailable` | Active account, availability off | No matches |
| `suspended` | Suspended account | Cannot log in; no matches |
| `unverified` | Blood group unverified | No matches |
| `recent` | Donation seven days ago; next eligible date in future | No matches |
| `stale` | Availability last confirmed 31 days ago | No matches until reconfirmed |
| `withdrawn` | Outreach consent withdrawn | No matches |

Emails use `qa.bank.<bank ID>.<suffix>@example.com`. New accounts use the supplied
`TEST_DONOR_PASSWORD`; existing account passwords are never reset. All profiles have
synthetic NICs, phone numbers, dates of birth, addresses, city/province/district and
coordinates approximately 0.3–2.2 km from their bank. No gender field is needed.
These are test identities; external push delivery is suppressed for simulated donors.
The seed corrects the known erroneous Ratnapura fixture coordinates only while they
still equal the original bad values; the replacement is an approximate town centre
([GeoNames](https://www.geonames.org/1228730/ratnapura.html)), not a surveyed bank pin.

Ordinary reruns preserve seeded profiles and passwords. Use
`npm run seed:donors -- --refresh` to restore fixture availability, consent, verification
and donation-date scenarios after testing, or to renew the 30-day freshness window.
This explicitly resets simulated donor scenario fields, while retaining contact details
and passwords. Required district/location templates currently cover the six bank towns
and the ten existing test-donor districts; add a template before seeding another area.

For a manual location test, sign in as Ratnapura staff, submit an O+ request with a
20 km radius, and approve it as the platform administrator. Approval dispatches
notifications. Sign in as `qa.bank.7.eligible.opos@example.com` in the current local
database: the request should appear. The corresponding Jaffna account
`qa.bank.12.eligible.opos@example.com` should not see it and cannot accept it through
the API. The six exclusion accounts should not receive it either. Donors are not
permanently assigned to banks: matching uses coordinates and the selected radius,
so a donor may receive requests from multiple nearby banks. The distance is straight
line distance, not road travel time. The default radius is 20 km; a deliberately larger
radius can include more distant donors.

`npm run test:matching` verifies fixture repeatability, existing-data preservation,
all blood groups at all six banks, distance/radius exclusions, missing coordinates,
consent/availability/verification/donation interval, approval/expiry, notifications,
and HTTP login/request visibility/acceptance. It uses a disposable database and needs
the same CREATEDB-capable test account as `npm test`; existing application data is
not used for these checks. The matching suite is also included in `npm test`.

Network administration (existing `admin` role) adds the following protected endpoints:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/admin/network-overview` | Blood-bank counts and stock totals for approved, active banks |
| GET / POST | `/api/admin/organizations` | Full institution directory / create a pending institution |
| GET / PATCH | `/api/admin/organizations/:id` | Bank-specific stock, staff and active requests / edit institution details |
| PATCH | `/api/admin/organizations/:id/access` | `{ "isActive": false }` suspends institution access and revokes staff sessions; `true` reactivates access |
| GET / POST | `/api/admin/staff` | Staff directory / provision an active account at an approved, active institution |

Create/edit fields are `name`, `type` (create only: `bloodbank` or `hospital`),
`district`, `address`, `contactPhone`, `contactEmail`, `latitude`, `longitude`,
and `registrationEvidenceUrl`. Only name/type are required on creation. PATCH replaces
the editable detail fields; send the complete form. Coordinates must be supplied together.
Staff provisioning accepts `email`, `password`, `role`, `organizationId` and enforces
the existing password rules and institution/role match. It does not send invitations.
The existing approval, donor-review, user-status and audit endpoints remain available.

`GET /api/institution/donors` returns `donors`, `total`, `page`, and `can_manage`,
with 20 records per page. It accepts `page`, `search`, `bloodGroup` and `status`.
Blood banks list their district's donors; an exact numeric ID (optionally prefixed
with `#`) permits lookup across districts. Other text searches stay within the
district. Donation counts and dates are scoped to the requesting institution.
Hospitals see only donors with donation records at their institution.

Apply migration 013 before starting the updated API.
`POST /api/institution/donors/:id/suspension-requests` accepts a required `reason`
(up to 500 characters). Only a primary blood bank admin may submit a request for
an active donor currently registered in the same district. Exact-ID lookup in
another district does not grant this permission. Pending requests leave accounts
and sessions unchanged. Each donor can have only one pending request.
`GET /api/admin/donor-suspensions` lists the review queue with `approvalStatus`,
`search` and `page` filters (20 per page).
`PATCH /api/admin/donor-suspensions/:id/review` accepts `decision` (`Approved` or
`Rejected`) and a rejection `reason` (up to 2000 characters). Only super admins
may review. Approval rechecks district and bank eligibility, suspends the account,
revokes sessions, closes request participation and cancels queued push messages
in one audited transaction. Rejection leaves the donor active. Duplicate reviews
return 409. Bank admins have no direct status or reactivation endpoint.

Blood banks may send private
health alerts to an active donor selected by ID, including another district;
hospital health alerts remain limited to their own donation records. Sent message
history is visible only to the sending institution; the message itself is also
visible to its authenticated donor recipient.

Donor blood-group reviews are routed using the donor profile district. The primary
account for an approved blood bank can review pending donor documents from its own
district in the institution portal. Donor document review is not available in the
super admin workspace.
Apply migration 003 before running the updated server.

See [the admin requirements](../docs/SUPER_ADMIN_DASHBOARD.md),
[the security review](../docs/BACKEND_SECURITY_REVIEW.md) and [migration notes](../database/README.md).

## Account-first blood bank onboarding

Apply migrations through 005 before running the updated portal. Existing bank links, passwords and roles are preserved. Primary bank accounts can now exist with `organization_id = NULL`; login/token issuance still rejects staff without an approved, active organization.

- `POST /api/admin/bank-accounts`: admin-only; `accountEmail` and strong `password`. Creates an unassigned primary login with `must_change_password = true`.
- `GET /api/admin/bank-accounts`: includes assigned and unassigned primary accounts using a left join; ordinary teammates are excluded.
- `POST /api/admin/blood-banks`: admin-only; standalone bank details plus `type: "bloodbank"` and `accountId` referencing an active, unassigned primary login. Requires district, address and coordinates. Creates the approved bank and assigns the selected login in one transaction. It does not create new credentials.
- `POST /api/admin/blood-banks/:id/account`: admin-only; `accountId` assigns a pre-created, unused login to an existing approved, active bank without a primary account. No email/password fields are accepted for account creation here.
- Row locks and the partial unique index prevent duplicate/concurrent account assignments. An audit or registration failure preserves the unassigned account for retry.
- Login/current-user responses include `user.mustChangePassword`. `POST /api/auth/change-password` requires authentication, `currentPassword`, a strong `password`, and `confirmPassword`. It clears the first-use requirement and revokes sessions. Email/OTP recovery does the same.
- Public `/api/organizations/register` rejects blood-bank registration and `/api/staff/register` rejects blood-bank staff. Hospital behavior remains.

The admin UI supports copying credentials for manual handover to the bank contact. It keeps newly created credentials in memory between the two steps and clears them after final handover or session exit. No credentials are returned from database reads. The bank dashboard and teammate management will be developed separately. Audit persistence remains enabled despite removing activity-log UI.

## Requests for multiple blood groups

`POST /api/requests` accepts `bloodGroups`, an array of one to eight distinct blood
groups, plus `requiredUnits` as one shared total. For example, selecting
`["O+", "O-"]` and `requiredUnits: 5` creates one request for five total units,
awaiting one super admin approval. Selecting all eight groups is supported.
Legacy clients may still send a single `bloodGroup`; send one of these fields.
Empty, repeated or unrecognized groups are rejected. Existing single-group records
continue working. Run migration 014 before starting the updated API.

After approval, eligible donors whose verified group is selected can see the
request, subject to the existing radius, consent, availability and interval rules.
Donors receive one notification each per request. Confirmed donations from any
selected group contribute to the shared total and record the actual donor group.
Available inventory is reported separately. Request API payloads include selected groups for bank, super admin and
mobile displays.

## Clearing donor notifications

Apply migration 016 before starting this API. Donors can PATCH
`/api/notifications/:id/clear` or `/api/notifications/clear-all` with
`{throughId: <highest notification ID shown when confirmation opens>}`.
Both operations are owner-scoped, audited and repeat-safe. They persist
`dismissed_at` and mark cleared notices read; inbox queries and unread counts
exclude them. Requests, responses, active missions, donations and private health
messages remain intact. Queued pushes are cancelled and dispatch cannot restore
a dismissed inbox row. New notices above the cutoff remain visible.

## Local testing limits

Local testing has no API request/upload/auth throttling, login or OTP attempt
lockouts, OTP resend cooldowns, or coordinator-message cooldowns. This is the
default for development, including an unset `NODE_ENV`. Set `RATE_LIMITS_ENABLED=true`
to exercise those limits locally. `NODE_ENV=production` and `NODE_ENV=test` always
enforce limits. Code expiry, correct credentials, account status and one-time
proof consumption remain required. Run `npm run test:rate-limits` for the
environment policy and all seven middleware limiters without database mutations.

## Attendance and donor visits

Request visibility is separate from the recorded donation interval: matching
requests stay visible after donation. Cards include `canAccept`,
`acceptanceBlockedReason` and `nextEligibleDate`. Production/test rejects acceptance
and collection during the interval. Local development temporarily bypasses those
checks to allow repeat testing with the same account; set
`ENFORCE_DONATION_INTERVAL=true` to exercise the original checks locally. A false
override never bypasses production/test enforcement. Actual dates and donation
totals always update normally using `DONATION_INTERVAL_DAYS` (default 90).

Run migration 015 before starting the API. `POST /api/requests/:id/attendance`
acknowledges an accepted donor and sends a deduplicated inbox notification through
the existing push queue. It never creates a donation or changes inventory.
The former `POST /api/requests/:id/donations` returns a next-step error.

The Donors workspace uses `POST /api/institution/donors/lookup` with an exact
`{type: "id" | "nic", value}`. NIC values stay out of URLs, results and audit metadata.
`GET /api/institution/donors/:id` returns masked identity, recorded donation dates,
history and only this institution's visits. Blood banks support exact cross-district
lookup; hospitals require a prior donation or accepted request at their institution.
No endpoint permits arbitrary editing of donor identity, group or totals.

`POST /api/institution/donors/:id/visits` records an identity-checked walk-in arrival
using a UUID `operationKey`. Accepted requests must use attendance confirmation first.
`POST /api/institution/donors/:id/visits/:visitId/outcome` accepts `expectedVersion`,
`operationKey`, `identityConfirmed: true` and `outcome`. Confirmed visits can become
`arrived` or `no_show`; arrived visits can become `not_collected` or `collected`.
Collection also requires a valid `collectionDate` between arrival and today in
Sri Lanka, a verified group and the configured donation interval. Collection is
one unit, records donor group/staff/institution/date, updates the donor interval,
closes their mission, counts toward the linked request target and notifies them.
It never modifies available stock. Staff use Inventory for that separate report.
Completed outcomes are immutable through these endpoints; events and audit records
preserve transitions. Duplicate operation keys are safe; stale versions are rejected.
Visits survive request expiry or closure. Donors may cancel confirmed attendance;
after check-in staff must record the visit outcome. Existing suspension and private
health-message permissions remain separate.

The design prototype is `docs/design/donor-visits.html`. `npm run test:matching`
exercises visit outcomes against a disposable database. Dashboard browser tests
exercise the actual UI, API and disposable database with synthetic donors.

# Database (PostgreSQL + PostGIS)

`migration_017_home_location.sql` records when a donor explicitly confirms their
home address and map pin through Profile. Existing addresses and coordinates are
preserved and remain unconfirmed. Back up the database and run `npm run migrate`
before starting the updated API.

The current schema uses PostgreSQL tables and numeric coordinates; the PostGIS matching
engine and its spatial indexes are not yet implemented.

For a new empty database, run `npm run db:init` from `backend`. For an existing database,
back it up and run `npm run migrate`. The runner serializes migrations with an advisory
lock, applies all pending SQL files in one transaction, and records file checksums in
`schema_migrations`. Re-running applied migrations does not repeat their side effects.

`migration_001_auth_tables.sql` adds auth tables/columns to older installations.
`migration_002_security_hardening.sql` adds secure proof hashes, session versions,
a durable reset-email queue, normalized identity indexes, a single pending donor review
per donor, coordinate/counter constraints, and timezone-aware timestamps.

`migration_003_admin_network.sql` adds institution district, contact email and an
`is_active` access switch for network administration. Existing institutions keep
access enabled; contact/location metadata is optional. Suspending an approved
institution is separate from rejecting its registration and revokes staff sessions.

`migration_004_bank_onboarding.sql` adds the historical bank hierarchy and a unique
primary account per bank. `migration_011_standalone_blood_banks.sql` removes the
hierarchy, makes each blood bank standalone, and preserves hospital department labels.
New admin-provisioned bank accounts must
replace their temporary password. Existing accounts retain their passwords and do
not receive a forced reset. The migration runner accepts equivalent LF/CRLF SQL
checkouts while continuing to reject substantive changes to applied migrations.

The upgrade intentionally logs out pre-upgrade sessions, invalidates old registration
codes and insecure reset grants, and normalizes emails, NICs, and Sri Lankan phone formats.
It preserves users, password hashes, profiles, verification documents, and audit history.
Legacy naive timestamps are interpreted as UTC; installations that historically stored
another timezone must adapt that conversion before running the migration.

Duplicate normalized emails/NICs/phone numbers or duplicate pending donor reviews cause
the transaction to fail, preserving the existing database. Resolve those conflicts
explicitly; the migration does not guess which account/document to delete.

Donor blood groups remain unverified until an administrator approves an actual document.
Approval updates `blood_group` and `blood_group_verified` in the same transaction.
Future matching queries must require this flag alongside availability and eligibility.

`migration_010_donor_district.sql` adds donor district data for routing blood-group
verification. The mobile signup flow now requires a district. Pending submissions are
reviewed by the primary admin of the approved blood bank in that district. Donor document
review is handled in the blood bank workspace.

`migration_012_donor_address.sql` adds an optional donor residential address. City
and province are already supported by migration 009. Outreach matches by coordinates
and request radius, rather than district labels or an assigned blood bank. Development
test profiles can be populated separately with `npm run seed:donors` (see backend README).

`migration_013_donor_suspension_requests.sql` stores district-scoped suspension
requests and their super admin review history. One pending request per donor is
enforced by a partial unique index. Applying it leaves existing donor account
statuses, sessions and records unchanged. Run `npm run migrate` from `backend`
before starting the updated API.

Run the API with a limited database role, not a PostgreSQL superuser. Use a separate
migration owner and a separate CREATEDB-capable test account. Production backups, database
TLS, document access control, retention policies, and monitoring require deployment setup.

`migration_014_multi_group_requests.sql` adds selected blood groups to a single
request. Existing records retain their original single group; NULL `blood_groups`
means the legacy `blood_group`. New records store one to eight selected groups,
with `blood_group` retaining the first group for compatibility. `required_units`
is one total across those groups. Approval, donor notifications and fulfillment
remain attached to one request ID; inventory uses the actual donating donor's
group (recorded on the donation). Back up the database and run `npm run migrate` before starting this API.

`migration_015_donor_visits.sql` separates confirmed attendance, arrival and actual
collection. It adds institution-scoped visits, append-only application events,
optimistic versions and unique operation keys, plus a unique visit link and blood
group snapshot on new donation records. Existing donation and inventory records
are preserved. Only actual collection changes donor history and eligibility;
available inventory is updated separately through Inventory. Accepted-request
visits remain recordable after request closure/expiry. Run `npm run migrate`
before starting the updated backend; startup checks require the new tables.

`migration_016_notification_dismissal.sql` adds persistent inbox dismissal.
Clearing a notice hides it and marks it read, without deleting the notification
row used for request responses, active missions or private health-message links.
Queued pushes for cleared notices are cancelled, and matching reconciliation
does not restore them. Back up the database and run `npm run migrate` before
starting this version of the API.

`migration_005_account_first_onboarding.sql` allows primary bank accounts to exist before a bank record is created. Unassigned accounts remain unable to authenticate. Registering a bank assigns one pre-created account atomically; the unique primary-account index continues to prevent duplicate bank links. Existing assignments and credentials are preserved.

Registration requires a written home address and explicit confirmation of the map
pin. Migration 018 stores straight-line distances for each donor and institution
with saved coordinates. Changes to either pin refresh the stored distances.
Request matching and coverage use the requesting institution's distance. Existing
pins are backfilled without marking them confirmed or assigning bank membership.

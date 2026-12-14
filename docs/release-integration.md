# Integration setup and operating policy

## Whole-blood interval

The Sri Lankan National Blood Transfusion Service donor page states
“Minimum 4 months between donations.” The source is
https://nbts.health.gov.lk/donate-blood/, accessed 2026-12-14. The page displays no
publication or revision date for that rule. It does not specify a fixed day count
or a month-end algorithm.

The project owner selected four calendar months for the software reminder, with
clinical sign-off pending. This choice is a software interpretation of the public
wording. A qualified blood-bank supervisor must approve the operational policy
before clinical deployment.

`backend/src/config/donationInterval.ts` is authoritative. With
`DONATION_INTERVAL_MONTHS=4`, PostgreSQL adds four calendar months and clamps the
day to the last valid day of a shorter target month. For example, 2026-10-31 becomes
2027-02-28 and 2023-10-31 becomes 2024-02-29. Four calendar months are not generally
120 days. An explicitly configured `DONATION_INTERVAL_DAYS` selects a fixed-day
override and takes precedence. Use that override only for a separately approved
policy. An empty or invalid configured interval fails validation.

Matching, push eligibility, request acceptance, actual collection, profile dates
and reminders bind the same policy as a PostgreSQL interval. Stored deferrals are
respected using the greatest stored and policy-derived next date. Historical
donation dates are preserved. New actual collections save the calculated date.
The mobile app consumes the backend date and does not independently add an
interval to donation history. Its date utility calculates remaining calendar days
against a server-provided next date.

Local development retains the existing acceptance/collection bypass unless
`ENFORCE_DONATION_INTERVAL=true`. Production and tests always enforce the interval.
This is a whole-blood data model. Other donation types and the full clinical donor
selection assessment require qualified staff.

The application preserves this message.

> Eligibility reminders are informational only. Final donation eligibility is determined by qualified blood-bank personnel.

## Business dates and timestamps

Business dates use `Asia/Colombo`. UTC timestamps remain instants. PostgreSQL
connections keep `timezone=UTC`; explicit `AT TIME ZONE 'Asia/Colombo'` expressions
derive collection dates, daily boundaries and the monthly reporting boundary.
Date-only values use the PostgreSQL date parser and remain `YYYY-MM-DD` strings.
Display utilities preserve date-only strings and format timestamp instants in
Colombo time. At 18:30 UTC, the Sri Lankan business date advances to the next day.

`npm run test:timezone` checks utility boundaries. `npm run test:postgis` additionally
checks actual PostgreSQL arithmetic across timezones, leap years and month ends.

## Actual PostGIS

Use a PostGIS build matching the server's PostgreSQL major version. Official
Windows packages are listed at
https://postgis.net/documentation/getting_started/install_windows/released_versions/.
The OSGeo package README describes copying its directory structure into the
matching PostgreSQL installation. Stack Builder also provides installation.
The core `postgis` extension is sufficient for BloodLink. Raster, TIGER geocoding
and topology extensions are optional and unused.

Run migration 019 in a disposable database before applying it to an application
database. Verify `SELECT postgis_full_version()` and the geography columns and
GiST indexes. Back up the application database before migrating it. The migration
owner needs permission to install the extension. The application role should
remain a limited role.

Saved numeric latitude and longitude remain the source values. Triggers populate
`geography(Point,4326)` in longitude/latitude order. `ST_DWithin` receives metres
for radius filtering; `ST_Distance / 1000` supplies kilometres for presentation.
The legacy distance table remains installed for compatibility. Current matching,
coverage and bank-directory distance queries use PostGIS.

The spatial test writes an actual `EXPLAIN (ANALYZE, BUFFERS)` plan under ignored
`.qa-private/release/spatial-query-plan.json`. It uses synthetic data. Production
query tuning should be evaluated against deployment size and workload.

For rollback, restore the backup into an isolated database and use the matching
application version. Do not drop extension dependencies from a running current
application. A later migration can retire the old distance cache after all users
and external dependencies have been checked.

## Firebase HTTP v1 and native apps

The backend uses Google Application Default Credentials with the
`firebase.messaging` OAuth scope. Set `PUSH_TRANSPORT=fcm`, `FCM_PROJECT_ID` and an
appropriate ADC mechanism such as `GOOGLE_APPLICATION_CREDENTIALS` pointing to a
private service-account file. Enable the Firebase Cloud Messaging API and grant
the service account the permission to send FCM messages for that project. Keep
service-account files outside the repository and public web roots.

The native Android package and iOS bundle ID default to `lk.bloodlink.donor`.
Preserve an existing release identity. Register those exact apps in the same
Firebase project, supply the matching `google-services.json` and
`GoogleService-Info.plist` through the ignored local files or configured paths,
and rebuild. iOS also requires Apple push capabilities, an APNs key/certificate
configured in Firebase and appropriate provisioning. The config includes static
iOS frameworks, remote-notification background mode, Firebase messaging and the
Expo notification plugin. Notification dependencies must match Expo SDK 57.

A custom native build is required. Expo Go and the browser's no-op push adapter
cannot establish native delivery. The browser inbox continues to use the API.
The Android `bloodlink-requests` channel is shared by server pushes and local
foreground notifications. Permission denial returns a nonfatal registration
state. In-app notices continue independently of push availability.

Device registration requires a current authenticated donor session. The server
returns a device ID, keeps tokens private, rejects another account's registered
token and limits owner registrations. Refresh replaces the local device ID and
removes the previous registration. Sign-out clears local authentication promptly,
stops token-refresh handling and attempts owner-scoped device cleanup using the
captured session token. The server also requires an unrevoked session family for
delivery. Late registration after logout is cancelled and cleaned up.

Request pushes include notification and request IDs for navigation. Health
previews remain generic and open the private inbox. The worker persists retries,
rejects stale/ineligible targets and preserves the inbox when transport fails.
Failed jobs need operational monitoring. FCM acceptance alone does not prove
the operating system displayed a notification.

## Physical-device acceptance checklist

Record the app build, OS, Firebase project and permission state in a private test
record. Do not include tokens, donor data or service-account contents in reports.

1. Install a custom build on a physical Android device and sign in as a synthetic,
   verified, available and consenting donor with a saved matching pin.
2. Grant notification permission. Verify owner-scoped device registration without
   printing the token. Repeat with permission denied and confirm the app remains usable.
3. Create and approve an eligible nearby request through the institution and admin
   workspaces. Verify receipt in foreground, background and terminated states.
4. Tap each notification and verify the Requests view. Test a generic health notice
   and verify the inbox and recipient-only message access.
5. Exercise token refresh, sign out and verify cleanup and revoked-session delivery
   exclusion. Repeat after a temporary network outage.
6. Confirm attendance, record arrival, then record actual collection. Verify history
   and the approved policy-derived next date. Attendance alone must not create a donation.
7. Repeat the applicable scenarios on a physical iOS device with APNs configured.

## Automated checks

From `backend`, run `npm run type-check`, `npm run build` and `npm test`.
The aggregate suite includes authentication, authorization, rate limits, matching,
PostGIS, interval/timezone and push API/worker tests. Database suites create and
remove disposable databases. `TEST_DATABASE_URL` can select a separate test owner;
remote tests require it explicitly. Never point fixture mutations at real tables.

From `mobile-app`, run `npm run type-check`, `npm test`, `npx expo install --check`
and `npx expo export --platform web --output-dir ../.qa-private/mobile-map-export`.
The complete test command includes authentication, profile, activity, maps, UI,
push adapters, date utilities and sign-out. Native FCM tests use injected adapters.

From `web-dashboard`, run `npm run type-check`, `npm run build`, `npm run lint`,
`npm test`, `npm run test:browser` and `npm run test:institution-browser`.
The institution browser suite uses actual API/PostgreSQL integration. Google Maps
is simulated in the regression suite. Set `CHROMIUM_PATH` to installed Chrome if
needed. Keep review images and diagnostic artifacts under ignored `.qa-private`.

# BloodLink project guide

Location matching now supports explicit foreground GPS sharing through Profile.
Migration 021 stores one temporary fix separately from home. The shared matching
SQL selects fresh consented GPS, then explicitly confirmed home, then no point.
See docs/location-audit.md. Directions remains independent of matching consent.

This file is the starting point for future coding agents. Read it before editing
the repository, then inspect the current code and package manifests. Keep this
guide current when a workflow, configuration requirement or map integration changes.

## Product purpose

BloodLink coordinates blood donations in Sri Lanka between donors, blood banks,
hospitals and a platform administrator. It should help institutions reach eligible
nearby donors and help donors find a real institution and its correct entrance.
It is not a public directory of donor locations or medical records.

- Donors use the Expo mobile application: registration and verification,
  availability/consent, approved matching requests, active missions, donation
  history, private health messages, and a blood bank map with stock information.
- Blood bank and hospital staff use the web dashboard for inventory and requests.
  The primary blood bank account also manages teammates and district donor reviews.
- The super admin manages institutions/accounts and reviews requests. Blood
  requests reach eligible donors only after approval.
- The required donor suspension workflow is separate from request approval: a primary blood bank
  admin can request suspension of an active donor registered in the same district.
  Submission leaves the donor active. Only super admin approval suspends the
  entire account and revokes sessions. Rejection leaves access unchanged. The
  current dashboard and API still apply district-scoped suspension directly,
  so the required review workflow remains an implementation gap.

## Repository and authoritative sources

- `mobile-app/`: React Native/Expo donor app. `App.tsx` switches screens; feature
  folders live under `src/banks`, `requests`, `profile`, `notifications`, `history`.
- `web-dashboard/`: Vite/React/TypeScript. Super admin UI starts in `src/App.tsx`;
  bank/hospital UI starts in `src/institution/InstitutionPortal.tsx`.
- Mobile profile loading and editing use authenticated GET/PATCH requests to
  `/api/donors/me` through `src/profile/services/profileService.ts`. Keep the full
  server profile, including district, donation totals and verification data;
  `/api/auth/me` is an account/session response, not the full donor profile.
  Send only changed editable fields. After saving, refresh the account context so
  other screens show the new name. Show save failures inline on the edit screen.
  Profile also edits the private home address and matching pin using platform
  maps in `src/location`. Address/pin changes require explicit confirmation and
  save together with `homeLocationConfirmed: true`; unrelated edits leave them
  unchanged. Migration 017 adds `home_location_confirmed_at`, without confirming
  existing coordinates. Web address search uses Places with Geocoding fallback
  and the existing mobile Maps key; native users tap or drag the pin. Neither
  picker requests device location. Coordinates are returned only to the donor's
  authenticated profile, never the public bank directory.
  Browser home search uses the typed address without appending the registered
  district, shows the first result on the map immediately, and still requires
  explicit pin confirmation before saving. Empty Places results also try Geocoding.
- `backend/`: Express/TypeScript/PostgreSQL. `src/index.ts` checks schema readiness
  before listening on port 4000; `src/app.ts` mounts the REST routes.
- `database/`: baseline schema and ordered `migration_NNN_*.sql` migrations.
- `docs/`: requirements, security review and project background. Some early
  proposal/README text describes planned functionality; verify it against code.
- Read each application's `package.json` for exact versions and commands. There
  is no npm application at the repository root. Use Node.js 24.3+ in the 24.x
  series. The mobile manifests use Expo SDK 58 and React Native 0.88. Keep
  dependency changes focused on the requested work.

## Map vision and data flow

1. Super admin selects a bank's position in `web-dashboard/src/LocationPicker.tsx`.
   `src/googleMaps.ts` loads Maps JavaScript/Places and resolves the address.
2. The backend stores institution latitude/longitude and the confirmed address.
   The donor directory endpoint is `GET /api/donors/banks`, implemented in
   `backend/src/controllers/banks.controller.ts`. It returns approved active
   institutions, stocks, saved coordinates and optional straight-line distances.
3. `mobile-app/src/banks/services/banksService.ts` and `useBloodBanks.ts` load this
   data. `BanksScreen.tsx` applies search/district/stock filters to both list and map.
   The bank selector uses the institution ID, not the district name. Ratnapura and
   Balangoda are distinct institutions in the same district and must retain their
   own records. "All blood banks" lists all public banks without assigning one
   bank's inventory to the entire list. Explicit selection shows that bank's full
   name, contact information and all eight stock groups; missing reports are not
   zero stock. District filtering is a separate control under Filters.
4. `src/banks/maps/BloodBanksMap.web.tsx` uses the real Maps JavaScript SDK in the
   browser. `BloodBanksMap.tsx` uses `react-native-maps` on native devices. Metro
   selects the platform implementation; do not import native maps into a web bundle.
5. Use exact saved coordinates for markers and directions. The shared directions
   helper is `src/requests/utils/directions.ts`. Never replace a saved pin with a
   bank-name search, fabricate road/pin drawings, or silently convert missing
   coordinates to zero. Invalid/missing pins stay out of the map; the list remains.
6. A selected pin updates bank details/stock context. Empty filters must not show
   an unrelated nearest bank. Keep Google attribution unobstructed and preserve
   useful loading, retry, missing-location and map-unavailable states.
   The browser uses a custom blood-drop marker for BloodLink banks. The selected
   bank is crimson and the other banks are navy. Google renders the base map.

The map does not request device location automatically. Backend distance/matching
uses the donor's saved matching location. Only public institution positions belong
in the donor map response. Migration 019 adds PostGIS geography points and GiST
indexes. Matching uses ST_DWithin in metres and ST_Distance / 1000 for kilometres
in `backend/src/services/coordination.service.ts`. Migration 018 distances remain
for compatibility; runtime matching no longer reads that table. Distance is not road travel time. Eligibility/consent/availability rules
remain server-side; use the configured donation interval from the backend.

## Google Maps configuration

- Web dashboard: `web-dashboard/.env.local`, `VITE_GOOGLE_MAPS_API_KEY` and optional
  `VITE_GOOGLE_MAPS_MAP_ID`. Dashboard needs Maps JavaScript, Places (New) and the
  geocoding API used by its implementation.
- Mobile browser preview: ignored `mobile-app/.env.local`,
  `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` and optional `EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID`.
  This may use the existing web key, provided its website allowlist includes the
  mobile preview origin, normally `http://localhost:8081/*` (and the exact LAN
  hostname/IP if used). Restart Expo after changing environment variables.
- Native builds: `GOOGLE_MAPS_ANDROID_API_KEY` / `GOOGLE_MAPS_IOS_API_KEY`, read by
  `mobile-app/app.config.js`. Use separate platform-restricted keys from the same
  Google Cloud project. Enable Maps SDK for Android/iOS as applicable. Android
  restrictions must match package plus signing SHA-1; iOS matches bundle ID.
  The default native application ID is `lk.bloodlink.donor`; preserve any existing
  release identity when changing configuration. Rebuild native apps after changes.
- Expo Go uses its bundled native SDK; iOS can use Apple Maps when no custom
  Google native build is configured. Do not promise custom native Google key
  behavior based only on a successful browser test.
- `DEMO_MAP_ID` is the development map-ID fallback, not an API key. Never put API
  key values, credentials, tokens or real donor data in committed files/screenshots.
  Read `.env.example`; never print `.env.local` content during diagnostics.
- Check billing, enabled APIs, application/API restrictions and Google console
  diagnostics when tiles fail. Do not weaken key restrictions to hide an error.

## Local development and checks

Local development disables request throttling, login/OTP attempt lockouts and
OTP/coordinator resend cooldowns by default. `RATE_LIMITS_ENABLED=true` opts back
in for development. Production and `NODE_ENV=test` always enforce limits. Native
and web Expo development builds also skip OTP resend countdowns. Code expiry,
credential validation, session revocation and one-time proof checks still apply.
`backend`'s `npm run test:rate-limits` verifies unrestricted development traffic
and enforced limits outside development without connecting to the application DB.

Use `npm.cmd` / `npx.cmd` in PowerShell if script execution blocks npm's ps1 shim.
Run commands from the relevant application directory, not repository root.

- Backend: `npm ci`, `npm run db:init` for an empty database or `npm run migrate`
  for an existing database, then `npm run dev`; validation:
  `npm run type-check`, `npm test`, `npm run build`. Database-backed tests use
  disposable databases with a CREATEDB-capable local/test connection. Never run
  test mutations against real application tables or reseed real users.
- Dashboard: `npm ci`, `npm run dev`; validation: `npm test`, `npm run build`,
  `npm run lint`. Vite proxies `/api` to `127.0.0.1:4000` in development/preview.
  An independently deployed web server needs the equivalent reverse proxy or an
  explicit `VITE_API_URL`; do not assume Vite's proxy exists in production.
- Mobile: `npm ci`, `npm run type-check`, `npm run test:maps`, `npm run web`.
  Physical phones need a reachable backend host (`EXPO_PUBLIC_API_URL`) or Expo's
  inferred development host. `localhost` on a phone is the phone, not the laptop.
  Profile regression checks: `npm run test:profile`; browser name-save/failure/
  reload checks use `npm run test:profile-browser` with the same export/preview
  setup described below. API-backed persistence is covered by `backend`'s
  `npm run test:auth`, using disposable databases.
- Profile sign-out uses a cross-platform React Native `Modal`; do not put the
  action behind `Alert.alert`, which is unsupported in the browser preview.
  Clear local tokens before navigation without waiting for server revocation.
  Regression checks: `node --test tests/sign-out.test.cjs` from `mobile-app`,
  and `node tests/banks-browser.mjs --sign-out` after the web export below.
- Browser map regression: export from `mobile-app` with
  `npx expo export --platform web --output-dir ../.qa-private/mobile-map-export`,
  then run `node tests/banks-browser.mjs` with `CHROMIUM_PATH` pointing to Chrome.
  Default tests use synthetic bank data and a simulated Google SDK. Set
  `MAPS_LIVE=1` for a separate real-Google/key/origin check; it makes real Maps
  requests. Neither test should contact live donor APIs or expose the key.
- Keep verification artifacts in ignored `.qa-private/`. State honestly which
  checks were simulated, which used real services, and which platforms were not run.
- Run the complete mobile regression suite with `npm test`. Registration VM tests
  include the home-location imports, and request tests exercise the API service.
  Native FCM adapter tests use synthetic tokens and do not establish real delivery.
  Backend `npm test` includes actual disposable PostGIS and push-worker/API tests.

## Permissions and change discipline

- Request delivery: super admin approval dispatches eligible donors through
  `dispatchMatches`; the notification worker reconciles open requests each minute
  so newly verified/available donors can receive them too, without duplicate inbox
  rows. Bank membership is not a matching rule. Membership of the donor's verified
  blood group in the request's selected groups, saved coordinates
  within the request radius, active account, verification, fresh availability,
  consent and recorded donation interval all apply. Do not bypass these to make a
  particular test account receive an incompatible request.
- Multi-group requests are one request and one approval with one total unit target,
  not a separate request or quantity per group. `blood_requests.blood_groups` stores
  selected groups (migration 014); NULL falls back to the legacy `blood_group`.
  Keep `blood_group` as the first selected group for older single-group clients.
  New submissions use `bloodGroups: string[]`; reject empty/invalid/duplicate groups.
  Matching, coverage, push delivery and donation confirmation must all use group
  membership. Collection records each donor's actual group and fulfills the shared
  target. Dashboard shortcuts include all eight groups and O+ / O- together.
  Collection stores the actual donor blood group; it does not increase available
  inventory. Staff report available inventory separately through Inventory.
- Attendance and collection are separate. Blood requests confirms attendance and
  notifies the donor; Donors provides exact submitted ID/NIC lookup, arrival and
  visit outcomes. Only an arrived visit can become a recorded collection. Arrival,
  confirmation, cancellation, no-show and no collection never create donations or
  change the recorded interval. Actual collection updates history, interval and
  request progress, with a donor inbox notification and queued push delivery.
  Migration 015 stores visits, versioned transitions, operation keys and events;
  existing donations remain untouched. Never restore the old request donation
  endpoint: it returns a next-step error for older clients. Donors see their real
  ID in Profile. Exact NIC lookup uses a POST body, masked results and no NIC audit
  metadata. Staff can record a verified walk-in arrival without a request. Request
  closure/expiry does not delete visits or prevent recording their actual outcome.
  Cross-district visit recording does not expand district suspension permissions.
  The clickable design reference is `docs/design/donor-visits.html`.
- Mobile `DonorActivityContext` owns the live request feed and navigation count.
  Requests, home and notifications refresh in the foreground every 30 seconds and
  when returning from the background. History refreshes every minute and on entry.
  History/notifications use authenticated backend endpoints, never sample stores.
  A response/accepted mission is not a donation: only staff-confirmed database
  records count. The profile interval uses the server's `nextEligibleDate`.
- Notifications loads 25 rows at a time using the authenticated before-ID cursor.
  Group dates in Asia/Colombo. Match a request notice to the live feed by request
  ID, never by blood group or hospital. Open that ID in Requests or its active
  mission. The browser inbox check is `node tests/banks-browser.mjs --inbox`
  using the same web export as the activity check.
- The notification inbox shows generic health previews; retrieve the recipient's
  private message only after they open it. Read actions persist on the backend.
  Donors can clear one notice or clear all current notices through authenticated
  PATCH `/api/notifications/:id/clear` and `/api/notifications/clear-all` (with
  `throughId`, captured when confirmation opens). Migration 016 uses `dismissed_at`
  to hide inbox items and exclude them from unread counts. Never delete notification
  rows or change response/mission state when clearing. Keep private-message source
  records, cancel queued pushes, and do not resurrect dismissed notices during
  matching reconciliation. Newer notifications survive a clear-all confirmation.
  Browser regression `npm run test:activity-browser` uses synthetic intercepted API
  data, including failed response/retry; `backend`'s `npm run test:matching` exercises
  actual approval/delivery/acceptance/confirmation against a disposable database.

- Read-only cross-district donor lookup by exact donor ID does not authorize
  suspension requests outside the bank's district. Enforce scope on the server.
- Health messages remain visible only to the sending institution and recipient;
  notification previews stay generic. Never disclose donor coordinates/documents.
- Preserve current-database role/session checks, mandatory password changes,
  coalesced refresh-token rotation and transactional audit persistence.
- Read `database/README.md` before changing schema. Add a new migration; do not
  edit a migration already applied. Migration 013 stores donor suspension requests.
- Product error messages should explain a next step without HTTP codes, stack
  traces or gateway HTML. Preserve useful domain restrictions. Automatically
  retry only safe reads; uncertain writes must not be replayed automatically.
- The user prefers clean dashboards without tutorial cards or instruction boxes.
  Keep operational alerts, confirmation dialogs and validation feedback useful.
- The institution Donors tab uses action-driven loading and manual Refresh, not
  interval polling. The parent workspace must suspend its timer on `/bank/donors`
  so directory and open donor records do not refetch every 30 seconds. Search,
  filters, pagination and completed staff actions can load updated records.
- Request details show collected units from SUM(donations.units_donated) on
  /requests/me, separate from accepted responses. Back dismisses details and
  a confirmed decline sends declined to the existing response endpoint.
- Directions buttons, including Open Maps in request details, use `useDirections` to request a fresh foreground fix
  only on tap. Pass it to Google Maps as origin, with the saved bank pin as
  destination. Never store the live origin or use the profile pin as a fallback.
  Use HTTPS or localhost for browser geolocation and show errors inline.
- Make focused changes, preserve uncommitted user work, run relevant checks, and
  do not commit/push/deploy unless requested. See `docs/CONTRIBUTING.md` for branch
  and review conventions. No sub-agents are required by this guide.

## Request visibility and interval testing

The recorded donation interval does not hide otherwise matching requests from
Home or Requests. The API provides `canAccept`, `acceptanceBlockedReason` and
`nextEligibleDate`; all mobile acceptance entry points honor those fields.
Production enforces the interval on both acceptance and actual collection, and
does not send eligibility push alerts to interval-restricted donors. Local
development temporarily bypasses interval enforcement so the same account can
complete repeated test donations. The original checks remain in code behind
`donationIntervalEnforced()`; `ENFORCE_DONATION_INTERVAL=true` restores them for
local checks. `NODE_ENV=production` and `NODE_ENV=test` always enforce them.
Donation dates and next eligible dates use the backend calendar-month policy
(`DONATION_INTERVAL_MONTHS=4` by default). PostgreSQL clamps to the last valid day
of shorter target months. `DONATION_INTERVAL_DAYS`, when explicitly set, selects
a fixed-day override. Four calendar months must never be described as exactly
120 days. NBTS source and clinical sign-off requirements are in
`docs/release-integration.md`. Evaluate business dates in `Asia/Colombo`. Do not replace dates or reset real
accounts for tests.

## Native Push Notifications (FCM)

- `mobile-app/app.config.js` configures `@react-native-firebase/app` and
  `expo-notifications` (using `google-services.json` / `GoogleService-Info.plist`
  when present; never commit credential files).
- `mobile-app/src/services/pushNotifications.ts` handles permissions, Android
  notification channels, genuine FCM token registration (`POST /api/notifications/devices`),
  token refresh, foreground/background tap navigation, and logout cleanup;
  `pushNotifications.web.ts` provides a safe no-op stub for browser preview.

## Official references (checked 2026-12-10)

- [Expo native map setup](https://docs.expo.dev/versions/latest/sdk/map-view/)
- [react-native-maps installation and provider setup](https://github.com/react-native-maps/react-native-maps/blob/master/docs/installation.md)
- [Google key restrictions and separate platform keys](https://developers.google.com/maps/api-security-best-practices)
- [Google Maps JavaScript error codes](https://developers.google.com/maps/documentation/javascript/error-messages)
- [Google Maps URLs: coordinate-based directions](https://developers.google.com/maps/documentation/urls/guide)
- [Accessible Advanced Markers and gmp-click](https://developers.google.com/maps/documentation/javascript/advanced-markers/accessible-markers)

Registration requires a written home address and explicit confirmation of the map
pin. Migration 018 stores straight-line distances for each donor and institution
with saved coordinates. Changes to either pin refresh the stored distances.
Migration 019 supersedes that cache for matching and coverage with PostGIS. Existing
pins are backfilled without marking them confirmed or assigning bank membership.

Release integration checks and configuration requirements are documented in
`docs/release-integration.md`. Before release, run backend/mobile/web suites and
record any missing physical-device delivery or clinical sign-off explicitly.
Do not label a release ready solely from synthetic FCM adapter tests.

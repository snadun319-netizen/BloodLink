# BloodLink location audit

Audit date: 15 December 2026. Status: PARTIALLY COMPLETED.

## Findings and changes

Before this change, matching used donor_profiles.location (the saved numeric
coordinates synchronised into PostGIS by migration 019). GPS existed only for
Directions. There was no current-position matching endpoint or separate sharing
preference. Unconfirmed legacy home coordinates also participated in matching.

Migration 021 introduces a private single-row-per-donor temporary location,
separate from home. `donor_matching_location` selects fresh consented GPS first,
explicitly confirmed home second, otherwise NULL. Shared distance/radius helpers
use that selector in feeds, acceptance, dispatch, coverage and push revalidation.
All existing approval, group, account, verification, availability, interval and
processing/location/matching consent conditions remain in force. GPS is used for
all geographically matched requests, including emergencies. Institution pins
remain the destination. Distances use geography SRID 4326, metres in ST_DWithin,
and ST_Distance divided by 1000 for kilometres.

Registration validates address, Sri Lanka coordinate bounds and explicit
confirmation and writes home_location_confirmed_at. Profile edits save address
and coordinates together and retrieve the saved pin. Unrelated edits preserve it.
Manual address changes reset confirmation. The browser supports Places search
with geocoding fallback, selection and draggable pin. Native supports tapping and
dragging. Native address autocomplete and automatic reverse-geocoded address
replacement are NOT implemented; the typed address is preserved for confirmation.
The audit has not established the correctness of a real residential address.

## Foreground GPS and consent

Profile has a separate opt-in for current-position matching, independent of
OS permission and Directions. It explains the purpose before permission is
requested. Native uses Expo Location foreground High accuracy; browser uses
high-accuracy geolocation with maximumAge=0 and a 20-second timeout. Fixes must
have finite valid coordinates, reported accuracy 0–100 m and age at most 30 s.
Server permits at most 5 s future clock skew. Approximate/denied/timed-out fixes
clear the previous temporary fix when connected, retaining the sharing preference.
No valid fix means home fallback. Failed network writes display an error and the
previous server fix can remain usable until its expiry; offline revocation cannot
be promised immediate. The saved home pin is never replaced by GPS.

The provider acquires while active only, every five minutes and on foreground
return (minimum one minute between automatic attempts), with one request in flight.
No background tracking or location history. The server defaults to 600-second
expiry measured from observation, configurable via CURRENT_LOCATION_TTL_SECONDS
(30–1800). The UI describes the default. Expiry is checked at query time, without
waiting for cleanup. The notification worker nulls expired fix data and fixes for
deleted donors or revoked underlying privacy consents; if the worker is stopped,
expired data persists until restart but is never selected for matching.

Authenticated donor-only GET/PATCH /api/donors/me/current-location derives ownership
from the session, rejects donor IDs/unknown fields and validates writes. Enabling
requires the existing location, matching and processing consents. GET returns
preference and timestamps only, never the precise fix. No new staff/public location
endpoint exists and coordinates are not added to audit logs. Public bank results
contain institution positions only. The bank directory's displayed distance still
uses the saved home pin; navigation uses the current device origin independently.

## Architecture

```mermaid
flowchart TD
 A[Registration or Profile] --> B[Address and home pin confirmation]
 B --> H[(Saved home geography)]
 C[Profile sharing opt-in] --> D[Foreground GPS permission]
 D --> E[Accuracy and freshness validation]
 E --> F[Authenticated current-location API]
 F --> G[(Temporary fix and expiry)]
 H --> S[Select fresh consented GPS or confirmed home]
 G --> S
 S --> P[PostGIS radius and distance to institution]
 P --> R[Approval and donor eligibility rules]
 R --> N[Persistent inbox and queued push]
```

## Actual verification

- Backend and mobile TypeScript checks passed.
- Mobile suite: 119/119 passed. Existing simulated native Directions checks cover
  permission denied, inaccurate/stale positions and explicit origin routing.
- Actual disposable PostgreSQL/PostGIS suite passed: previous backfill, triggers,
  coordinate bounds, institution movement, radius boundaries, calendar dates and
  10,000-row home GiST query; new assertions verify nearby home fallback, distant
  fresh GPS priority, expired GPS fallback, distant home/nearby GPS priority,
  GPS consent withdrawal, no confirmed source exclusion, distance and unchanged home.
- Matching integration suite passed, including new HTTP assertions for 401 without
  authentication, rejection of another donor ID, invalid latitude, poor accuracy,
  stale observation, successful self-update, coordinate-free status, other-donor
  isolation and immediate clearing on withdrawal. Existing home persistence,
  7 km matching, approval, group, attendance and notification cases also passed.
- Existing synthetic matching fixtures were explicitly confirmed in the disposable
  tests; real legacy coordinates have NOT been silently confirmed.
- Push integration passed with a distant-home donor whose fresh GPS is nearby:
  real HTTP device ownership, dispatch, private payload, durable retry, interval
  protection and unregistration. The FCM sender was injected; no Firebase delivery.
- The 10,000-row index test measures the original home predicate. The dynamic
  selection function is not proven to retain that index plan; its per-donor lookup
  and production dispatch latency require a separate benchmark before scale claims.
- No physical Android/iOS GPS, live Google address accuracy, real FCM delivery or
  real device movement was verified. Browser/synthetic coordinates are simulations.

## Installation and manual acceptance

Back up the original database, run backend npm run migrate, then restart API and
worker. Migration 021 must precede the new API. No application data was modified
by the disposable tests. Restart Expo; rebuild custom native apps for updated iOS
permission wording. Use HTTPS or localhost for browser permission.

With synthetic verified, available, consenting donors and an approved compatible
request, test: home near/GPS denied; home far/GPS near; home near/GPS far; disable
GPS then retry sharing; wait beyond expiry; withdraw sharing; revoke underlying
consent; use neither pin; edit home; move institution; move device. Check feed,
dispatch and worker revalidation, distance, persisted home and inbox. Confirm a
second donor cannot alter the first account and public responses reveal no donor
coordinates. Repeat on a physical Android handset, logging reported accuracy,
permission decisions and times without retaining personal coordinate history.
Configure real Firebase/native credentials separately and demonstrate delivery
on-device before marking notifications verified.

Outstanding: native address search/reverse geocoding parity, dedicated provider
permission/timeout/network tests, browser preference regression, physical-device
GPS tests, live delivery proof, dynamic-selector load benchmark and deployment of
migration 021. Do not label the complete location audit COMPLETED yet.

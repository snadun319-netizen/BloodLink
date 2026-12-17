# BloodLink

BloodLink coordinates blood donations in Sri Lanka. Donors use an Expo app, while blood banks, hospitals, and the platform administrator use a shared web dashboard. The Express API stores records in PostgreSQL and uses PostGIS for radius-based matching.

**SE5104 Mini Project · Group 7 · Department of Software Engineering, Faculty of Computing, Sabaragamuwa University of Sri Lanka**

| Component | Purpose |
| --- | --- |
| [Donor app](mobile-app/README.md) | Registration, verification, availability, requests, missions, donation history, and the blood bank directory |
| [Web dashboard](web-dashboard/README.md) | Institution stock, requests, donor visits, health alerts, blood camps, and platform administration |
| [Backend API](backend/README.md) | Authentication, approvals, matching, collection records, and notification delivery |
| [Database](database/README.md) | Baseline schema, ordered migrations, and database roles |
| [Documentation](docs/README.md) | Academic evidence, workflow references, and deployment requirements |

## Run locally

Use **Node.js 24.3 or later in the 24.x series**, npm, and a PostgreSQL server with PostGIS installed. Run npm commands from the relevant app directory. Use `npm.cmd` in PowerShell if Windows blocks the npm script shim.

1. Create an empty local PostgreSQL database. From `backend/`, copy `.env.example` to `.env` and set `DATABASE_URL`, two independent JWT secrets, and your own `ADMIN_EMAIL` and `ADMIN_PASSWORD`. See [API setup](backend/README.md).
2. From `backend/`, run `npm ci`, `npm run db:init`, `npm run seed`, and `npm run dev`. The API listens on port 4000 by default. For an existing database, follow the [migration guide](database/README.md).
3. In another terminal, from `web-dashboard/`, run `npm ci` and `npm run dev`. Open the URL printed by Vite, sign in with the administrator credentials you configured, and enroll an authenticator app when prompted.
4. In another terminal, from `mobile-app/`, run `npm ci` and `npm run web`. Open the Expo URL, usually `http://localhost:8081`. For a production web export or a phone on the local network, set a reachable `EXPO_PUBLIC_API_URL` ending in `/api`. See [mobile configuration](mobile-app/README.md).

For the map demo, configure origin-restricted Google Maps browser keys in each client's ignored `.env.local`. Local email OTPs appear in the backend terminal with `EMAIL_TRANSPORT=console`. Use synthetic donor identities and records for assessment.

## Demonstrate the workflow

1. In the dashboard, create a primary blood bank account, assign it to an approved bank, and save the bank's entrance pin. Sign in as bank staff and replace the temporary password.
2. Register a donor in the app, verify their email, confirm their home pin, and submit synthetic blood-group evidence. Review it from the appropriate bank workspace, then enable donor availability and outreach consent.
3. As institution staff, create a request with the matching blood group and radius. Approve it as platform administrator, then accept it in the donor app.
4. As staff, confirm attendance and record arrival and the collection outcome in **Donors**. The donor's history and request progress reflect recorded collections. Report available stock through **Blood stock**.

Matching uses a fresh, consented foreground GPS fix when available, then the confirmed home pin. The institution directory publishes saved bank locations. The API keeps donor locations and health records private.

## Verify the submission

| Directory | Commands |
| --- | --- |
| `backend/` | `npm run type-check`, `npm test`, `npm run test:security`, `npm run build` |
| `web-dashboard/` | `npm run lint`, `npm test`, `npm run build` |
| `mobile-app/` | `npm run lint`, `npm run format:check`, `npm run type-check`, `npm test`, `npm run build:check` |

Backend integration tests create disposable PostGIS databases. See [test database setup](backend/README.md#checks). GitHub Actions runs the three application jobs on pushes and pull requests targeting `develop` and `main`.

The [screenshot index](docs/report-evidence/SCREENSHOT_INDEX.md) records the academic evidence and how it was captured. The [integration guide](docs/release-integration.md) covers physical-device push, external services, and clinical sign-off required for deployment.

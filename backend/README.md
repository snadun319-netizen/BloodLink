# BloodLink backend

Express and TypeScript API for the donor app and web dashboard. PostgreSQL stores accounts, workflows, and notification queues. PostGIS handles location matching.

## Local setup

Use Node.js 24.3+ in the 24.x series and a local PostgreSQL server with PostGIS. Copy [`.env.example`](.env.example) to `.env`, then set:

- `DATABASE_URL` for your local database. Its migration role needs schema and PostGIS extension permissions.
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` to distinct random values of at least 32 characters. Run `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"` separately for each.
- `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` for the initial administrator. The seed preserves an existing administrator's password.
- `EMAIL_TRANSPORT=console` for local OTP testing and `CORS_ORIGINS` for the browser origins you use.

From `backend/`:

```sh
npm ci
npm run db:init
npm run seed
npm run dev
```

Use `db:init` for an empty database. Back up an existing database and run `npm run migrate` instead. See the [migration guide](../database/README.md). The API listens on port 4000 by default. Admin provisioning and fixture commands write to the configured database, so use a dedicated local demo database for assessment.

## Workflows

- Registration verifies email by OTP and requires a district, written home address, and confirmed map pin. Blood-group verification requires document review. Password recovery uses an expiring, single-use proof and revokes sessions after a successful reset.
- Institutions submit one request for one or more groups with a shared unit target. Super admin approval triggers matching. Matching evaluates consent, availability, verification, selected groups, and distance to the requesting institution.
- Donors may see a matching request during their recorded donation interval. The API reports `canAccept`, `acceptanceBlockedReason`, and `nextEligibleDate`. Test and production enforce the interval on acceptance and collection. Development can exercise these checks with `ENFORCE_DONATION_INTERVAL=true`. Dates follow the [integration policy](../docs/release-integration.md).
- Attendance, arrival, and collection are separate operations. Actual collections update the donor's history, eligibility date, and request progress. Staff report available stock separately.
- Private health details require authorized access. Workers process queued delivery and reconcile open blood requests. Device push requires Firebase configuration. Production email requires SMTP. See the [security runbook](../docs/PRODUCTION_SECURITY_RUNBOOK.md).

API route entry points are in [`src/app.ts`](src/app.ts) and [`src/routes/`](src/routes/). Workflow references are available in the [documentation index](../docs/README.md).

## Local fixtures

Use `npm run seed:stocks` to fill missing stock rows with sample quantities. Use `npm run seed:donors` with a strong `TEST_DONOR_PASSWORD` to create or complete simulated donor profiles for supported bank locations. Accounts use the format `qa.bank.<bank ID>.<scenario>@example.com`. Add `-- --refresh` to restore simulated scenario state. Keep both commands in development on the demo database.

To exercise development request limits and resend cooldowns, set `RATE_LIMITS_ENABLED=true`. Tests and production always enforce these limits.

## Checks

```sh
npm run type-check
npm test
npm run test:security
npm run build
```

Set `TEST_DATABASE_URL` to a dedicated test connection with `CREATEDB` and permission to install PostGIS in a disposable database. Tests create separate databases and remove them after execution. Some suites can fall back to a local application connection, so set the test connection explicitly when sharing a PostgreSQL server.

`npm run test:rate-limits` and `npm run test:client` can run without PostgreSQL. `npm start` runs the compiled API after building and migrating.

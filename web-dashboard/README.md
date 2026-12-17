# BloodLink web dashboard

A React, TypeScript, and Vite application for the super administrator and institution staff. The signed-in role determines the workspace.

## Run locally

Start the [backend](../backend/README.md) first. Use Node.js 24.3+ in the 24.x series, then run from `web-dashboard/`:

```sh
npm ci
npm run dev
```

Open the Vite URL, normally `http://localhost:5173`. The development and preview proxy forwards `/api` to `127.0.0.1:4000`. Sign in with a seeded administrator account or an active institution login. Primary bank accounts must change their temporary password on first sign-in.

## Workspaces

- **Super administrator** manages the approved institution network and primary bank accounts and reviews submitted blood requests. Register a bank by assigning a provisioned login and confirming its address and entrance pin.
- **Institution staff** report stock, submit blood requests, track donor responses, and confirm attendance. Look up donors in **Donors** to record arrival and visit outcomes. Recorded collection updates request progress and donor history. Stock is reported separately.
- **Primary blood bank administrators** also manage teammates, review district donor verification submissions, and manage blood camps. Authorized staff can use the [health alert workflow](../docs/HEALTH_ALERTS_WORKFLOW.md).

The project guide specifies super admin review before donor suspension. The current dashboard and API still apply district-scoped suspension directly from the primary blood bank account. Treat that workflow as an open implementation gap during assessment.

## Maps and deployment

Copy [`.env.example`](.env.example) to `.env.local` for Maps configuration. Set `VITE_GOOGLE_MAPS_API_KEY` to an origin-restricted browser key covering the Maps JavaScript, Places (New), and Geocoding APIs used by the picker. `VITE_GOOGLE_MAPS_MAP_ID` is optional for development. Restart Vite after changing configuration.

Confirm the institution pin at the entrance donors should use. The donor app uses the saved coordinates as the directions destination.

For deployment, serve `dist/` over HTTPS with an SPA fallback for dashboard routes. Configure a same-origin `/api` reverse proxy or build with `VITE_API_URL` pointing to the deployed API and allow the dashboard origin in backend CORS.

## Checks

```sh
npm run lint
npm test
npm run build
```

After building, `npm run test:browser` uses Chromium with synthetic API responses and a simulated Maps SDK. `npm run test:institution-browser` also needs the compiled backend and a CREATEDB-capable PostgreSQL/PostGIS test connection. It exercises the real API with a disposable database. Set `CHROMIUM_PATH` if browser detection fails. Test artifacts go under ignored `.qa-private/`.

Shared visual styles live in [`src/design-system.css`](src/design-system.css). See the [super admin requirements](../docs/SUPER_ADMIN_DASHBOARD.md) for the account onboarding workflow.

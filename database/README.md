# BloodLink database

BloodLink uses PostgreSQL and the core PostGIS extension. Install a PostGIS build matching your PostgreSQL server's major version before initializing or upgrading.

## Initialize or upgrade

Run these commands from [`backend/`](../backend/README.md) with a configured database connection.

| Database | Command |
| --- | --- |
| Empty local database | `npm run db:init` |
| Existing installation after backing up | `npm run migrate` |
| Disposable geospatial test database | `npm run test:postgis` |

`db:init` loads [the baseline schema](schema.sql), then applies pending migrations. The migration runner serializes changes with a PostgreSQL advisory lock, executes pending SQL in a transaction, and records checksums in `schema_migrations`. Add a numbered migration for schema changes and preserve applied files. Migration 006 is historical demo data and is skipped by default.

For deployment, use `MIGRATION_DATABASE_URL` for the migration owner and a limited `DATABASE_URL` for the runtime API. See [database role SQL](roles_and_permissions.sql) and the [security runbook](../docs/PRODUCTION_SECURITY_RUNBOOK.md). Give test tooling a separate `CREATEDB` connection that can provision PostGIS in its disposable databases.

## Migration history

| Range | Changes |
| --- | --- |
| 001–005 | Authentication, session and OTP hardening, institution administration, and bank account onboarding |
| 006–012 | Historical demo requests, operations, approval and alert workflows, matching and donor district/address, and standalone blood banks |
| 013–016 | Donor suspension approval, shared multi-group requests, attendance and visit outcomes, and persistent inbox dismissal |
| 017–021 | Home-pin confirmation, historical distance cache, indexed PostGIS matching, security hardening, and temporary consented GPS |
| 022–023 | Expanded health alerts and deferrals, and blood camp announcements |

PostGIS geography points are synchronized from saved coordinates, with longitude first. Matching uses `ST_DWithin` in metres. The runtime uses a fresh, consented foreground fix, then the confirmed home pin. Legacy coordinates can be backfilled without implying donor confirmation. Migration 018's distance cache is retained for compatibility.

Only an actual visit collection creates a donation and changes the recorded donation interval. PostgreSQL applies the configured policy using Colombo business dates. See [integration and operating policy](../docs/release-integration.md).

When upgrading older data, review migration 002's normalization and UTC timestamp assumptions. Resolve conflicting normalized identities or duplicate pending reviews before retrying a failed migration. For rollback, restore a pre-migration backup into an isolated database and run the matching application version.

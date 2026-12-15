# BloodLink web dashboard redesign

The dashboard uses a shared visual system across the super-admin and institution workspaces. The burgundy navigation rail carries the brand, while white working surfaces keep inventory, requests and donor records easy to scan.

## Design system

| Token | Value | Use |
| --- | --- | --- |
| Crimson | `#C5162E` | Primary actions, selection, critical stock |
| Burgundy | `#651B32` | Navigation and login identity |
| Surface | `#FFFFFF` | Forms, records and dialogs |
| Canvas | `#F5F6F8` | Workspace background |
| Ink | `#24313D` | Primary text |
| Muted | `#647180` | Supporting text |
| Success | `#237653` | Normal inventory and approved states |
| Warning | `#94600B` | Low inventory and pending states |

Inter is served locally as a variable WOFF2 font, with Segoe UI and Arial fallbacks. The font license is included with the asset. Page headings use 25–28 px, section headings 15–19 px, and operational text 12–14 px. Controls have 8 px corners, panels 12–14 px, and dialogs 16 px. Borders and restrained shadows establish hierarchy.

CSS uses ordered `base` and `legacy` layers. `src/design-system.css` owns the final shared styling without increasing the specificity of the existing workspace styles. Keep future visual rules there or in explicitly scoped component styles.

## Screens and improvements

- Shared login and temporary-password screen, with a password-visibility control on login.
- Super-admin overview, bank accounts, blood banks, request approvals and donor suspensions.
- Institution dashboard, blood stock, blood requests, donors, donor approvals, team and sent health alerts.
- Shared sidebar, breadcrumbs, account identity, refresh status, buttons, fields, searches, badges, pagination and dialogs.
- Blood-bank sorting by name, district or stock. Request approvals now paginate. Donor document approvals support search and pagination.
- Tables retain native table markup and use labelled records below 700 px. The shared `DataTable` component supplies mobile field labels from the actual column headings.
- The navigation drawer opens below 901 px, traps keyboard focus, closes on Escape and restores focus to its trigger. Hidden navigation cannot receive keyboard focus.
- Semantic stock colours, visible focus rings, reduced-motion support and a locally served font apply across both workspaces.

## Changed files

Created

- `src/design-system.css`
- `public/fonts/inter-latin.woff2`
- `public/fonts/LICENSE.txt`
- `REDESIGN.md`

Modified

- `src/index.css`, `src/main.tsx`, `src/App.css`, `src/App.tsx`
- `src/components.tsx`, `src/pages.tsx`
- `src/RequestReviewsPage.tsx`, `src/DonorSuspensionsPage.tsx`
- `src/institution/InstitutionPortal.tsx`, `src/institution/pages.tsx`
- `src/institution/DonorsPage.tsx`, `src/institution/DonorApprovalsPage.tsx`, `src/institution/DonorVisitDetails.tsx`
- `src/institution/institution.css`, `src/institution/workspace-pages.css`, `src/institution/donor-visits.css`
- `tests/dashboard-browser.mjs`, `tests/institution-browser.mjs`

## Verification and review images

Executed from `web-dashboard`

| Command | Result |
| --- | --- |
| `npm.cmd run build` | Passed |
| `npm.cmd run lint` | Exited successfully with warnings in existing hook, refresh-export and test patterns |
| `npm.cmd test` | All 17 API-client tests passed |
| `npm.cmd run test:browser` | Passed |
| `npm.cmd run test:institution-browser` | Passed |

The super-admin browser suite intercepts APIs and simulates Google Maps. It checks account-first setup, map selection and dragging, saved coordinates, handover, CSV export, errors and retry, authentication, password visibility, navigation focus and responsive layouts.

The institution browser suite runs the real API against an isolated disposable PostgreSQL database. It checks stock updates, institution isolation, request submission and approval, donor matching, attendance, arrival and actual collection, private health alerts, suspension review and team access. Its fixtures are synthetic. All five requested widths were checked at 320, 390, 768, 1024 and 1440 px. Donor approvals are included in the responsive route checks.

Review images are in the ignored repository folder `.qa-private`.

| View | Image relative to repository root |
| --- | --- |
| Login, desktop | `.qa-private/super-admin-review/login-desktop.png` |
| Login, mobile | `.qa-private/super-admin-review/login-mobile.png` |
| Network overview | `.qa-private/super-admin-review/overview-desktop.png` |
| Bank accounts, mobile | `.qa-private/super-admin-review/redesign-bank-accounts-390.png` |
| Institution dashboard | `.qa-private/bank-dashboard-review/01-dashboard.png` |
| Institution dashboard, mobile | `.qa-private/bank-dashboard-review/07-dashboard-mobile.png` |
| Blood stock | `.qa-private/bank-dashboard-review/02-blood-stock.png` |
| Requests, mobile | `.qa-private/bank-dashboard-review/11-requests-mobile.png` |
| Donor approvals, mobile | `.qa-private/bank-dashboard-review/redesign-donor-approvals-390.png` |
| Sent health alerts | `.qa-private/bank-dashboard-review/08-health-alerts.png` |
| Team | `.qa-private/bank-dashboard-review/09-team-directory.png` |

Each route checked in the responsive loops also has a `redesign-<route>-<width>.png` image in its workspace's review folder.

## Remaining limitations

The Maps checks exercise the simulated SDK. Live Google key authorization, billing and service availability were not validated by this redesign. Lint reports existing warnings concerning synchronous effect state, ref cleanup, mixed refresh exports and one test expression. No blocking workflow failure remained in the executed browser suites.

This redesign's source changes are confined to `web-dashboard`. Existing changes elsewhere in the working tree belong to earlier work.

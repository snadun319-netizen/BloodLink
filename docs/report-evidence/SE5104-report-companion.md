# BloodLink | SE5104 final report — yellow highlight companion
15 December 2026 • Local working tree based on cd86781, including uncommitted changes. The Word template itself is unchanged.

## Instructions to give ChatGPT
Use this evidence with the attached SE5104 Word template. Replace yellow guidance and placeholders in their existing sections and table cells. Preserve formatting, names, objective numbering and captions. Where an unhighlighted statement contradicts the evidence, flag it for correction. Write in clear academic English. Keep [TEAM CONFIRM] for unsupported claims. Do not invent people, metrics, approvals, dates, screenshots, hosting or citations. Separate implementation from actual test evidence. Use only references cited in the text.

## Chapter 3 — requirements gathering
The project proposal and requirements provide a baseline for four roles: donor, blood-bank staff, hospital staff and super administrator. A retrospective review compared these requirements with implemented screens, API rules and test cases. For example, the need to prevent unauthorised appeals maps to a pending state and administrator approval; geographic relevance maps to a confirmed donor pin and a request radius; confidentiality maps to restricted access to verification documents and health messages. These checks establish traceability, not stakeholder acceptance.
[TEAM CONFIRM] Describe the original elicitation method, who participated, dates, documents consulted and one requirement changed by feedback. If only desk research occurred, say so. Do not turn this repository review into a claimed hospital interview or survey.

### Table 3 — How addressed
- NFR-01 Performance: On a disposable PostgreSQL database with a 10,000-donor fixture, a 1 km ST_DWithin query used a GiST index. One EXPLAIN ANALYZE recorded 7.646 ms planning and 0.162 ms execution, returning one row. This excludes API transport, other matching filters, dispatch and concurrency. The 2 s API and 3 s complete matching targets remain unverified. Evidence: backend/src/test_postgis_matching.ts and .qa-private/release/spatial-query-plan.json.
- NFR-03 Usability: Separate donor and staff workflows, inline errors, confirmation before sensitive actions, visible priority labels and retry controls support task completion. No measured completion rate. Report the 80% target as unevaluated.
- NFR-04 Security: Add administrator TOTP and recovery-code support. Local development uses a Vite API proxy. Production requires HTTPS at the public endpoint and protected database connections; no live TLS certificate or provider was verified.
- NFR-05 Privacy: Saving a home address and pin requires explicit confirmation. Availability changes record outreach consent or withdrawal and its time. Notification permission is separate. Directions requests foreground location only on tap and sends the current origin and bank destination to Google Maps without replacing the saved matching address. Public bank listings exclude donor pins. Private health content is retrieved after opening a generic notice.
- NFR-06 Scalability: Shared relational records, spatial indexes, filtered queries, pagination and queued delivery support additional institutions and donors. The spatial test demonstrates index use, not a maximum capacity or simultaneous-user limit.
- NFR-07 Availability: Persistent jobs, retries with backoff, reconciliation of open requests, startup schema checks and backup tooling help recovery. No measured uptime, automatic failover or proven recovery time.
- NFR-09 Compatibility: Windows development environment, Google Chrome/Chromium automated browser sessions with mobile-width layouts and Expo web. Browser simulation is not a physical Android test. [TEAM CONFIRM] Add actual handset, OS, browser versions and dates only from test records.

### 3.5 Architecture — render as a diagram, not a screenshot of code
```mermaid
flowchart TB
 D[Donor: Expo / React Native] -->|REST /api| A[Node.js / Express / TypeScript]
 I[Bank and hospital portal] -->|REST /api| A
 S[Super admin portal] -->|REST /api| A
 A -->|Transactions and spatial queries| DB[(PostgreSQL + PostGIS)]
 A -->|Authorised uploads and downloads| F[Private document storage]
 W[Background workers] <-->|Jobs and delivery status| DB
 W --> M[SMTP email]
 W --> P[Firebase Cloud Messaging]
 P -. Native push when configured .-> D
 D --> G[Google Maps / Directions]
 S --> G
```
Caption: BloodLink logical architecture and external services. Both portals share one React/Vite application. Workers are logical components, not proof of separate production servers. For 3.6 update the old ten-migration claim: the repository contains migrations 001–023, including visits 015, PostGIS 019, temporary GPS sharing 021, extended health alerts 022, and blood camps 023. This does not establish the migration state of every deployment.

## Chapter 4 — implementation
### 4.2 Technology table
Alternative examples below are comparisons only. [TEAM CONFIRM] If the heading remains “considered”, list only options actually discussed.
- Dashboard: React, Vite and TypeScript; possible comparison Angular or Vue. Shared components suit tables, forms and role-specific workflows.
- Matching: replace the old row. PostgreSQL/PostGIS stores geography(Point,4326) with GiST indexes. ST_DWithin applies a radius in metres; ST_Distance provides distance in kilometres. Earlier numeric SQL and cached donor–bank distances are the comparison. Spatial indexing and consistent geographic units justify PostGIS. Distance means geographic proximity, not road distance.
- Notifications: PostgreSQL queue, FCM HTTP v1, native Firebase messaging and Expo notification handling. Native integration exists; live delivery is unverified.
- Maps: dashboard institution picker, donor home picker, bank directory and directions. Browser Google Maps and native map implementations differ.
- Authentication alternative: server-side sessions with secure cookies. Current approach uses short-lived tokens, rotating refresh credentials and server-side session checks across mobile and web.
- Email/documents alternatives: managed transactional email API and private object storage. SMTP via Nodemailer, upload checks, optional/configured scanning and PDF generation support verification and records.
- Hosting: verified local Windows setup with PostgreSQL 18, Node API, Vite and Expo. No cloud provider confirmed. A managed PostGIS database and hosted Node service are deployment options, not actual hosting. Local setup enables reproducible testing without production provisioning.

### 4.3 Tools
Git, GitHub pull requests, GitHub Actions, Dependabot configuration, PowerShell, npm, TypeScript, Node test runner, Expo CLI, Vite, Chrome automation, PostgreSQL EXPLAIN ANALYZE. CI configuration uses Node 20 and postgis/postgis:16-3.4. [TEAM CONFIRM] IDE, design tools, task board, Android Studio, Postman or other services before listing them.

### 4.4 Modules and suggested figures
1. Registration and dashboards: The donor completes a multi-step account form, verifies email by OTP and confirms a home address and matching pin. Email verification and blood-group verification are separate. Staff review submitted evidence. Sign-in establishes a session; provisioned accounts must change temporary credentials where required. The institution portal supports inventory, request creation, response monitoring and donor visits according to role. Super administrators manage institutions, accounts and approval queues. Show the registration pin, inventory and approval screens.
2. Home and Requests: GET /api/donors/home and GET /api/requests/me supply the donor summary and request feed. Normal cards show distance; Urgent and Emergency cards explicitly identify priority beside distance. Home highlights emergency matches. POST /api/requests/:id/respond records acceptance or decline. Accepted missions show the institution, confirmation status, directions and coordinator contact. Show the same request before and after acceptance.
3. Profile, history and inbox: /api/auth/me provides account context; GET/PATCH /api/donors/me handles the full profile. History reads recorded collections from the backend. Inbox reads, unread counts and dismissal persist; clearing a notice does not cancel a mission. PDF export supports donation records. Use redacted profile, history and generic inbox screenshots. Remove USE_MOCK claims.
4. Blood Banks: GET /api/donors/banks returns approved active institutions, saved pins and stock information. Search and district, group and stock filters narrow the list and map. Selection uses institution ID, so two banks in one district retain separate inventories. Missing reports differ from zero stock. The selected bank exposes contact options and directions. Both Directions buttons reject stale or imprecise readings and route from the current device position to the saved bank pin. Show filtered results and a selected marker.
5. Backend: Controllers validate input; middleware checks identity and permissions; services coordinate matching, notifications, visits and auditing. A pending request is hidden until super-admin approval. Approved requests match verified membership in any selected group, active status, consent, fresh availability and distance from the requesting institution. Membership of a particular bank is not required. One multi-group request has one shared target. The interval may block acceptance and collection without hiding a matching request. Attendance is not donation. Only a recorded collection updates history and progress. Available inventory is reported separately. [TEAM CONFIRM] Name backend contributors by PR or file history, not by assumption.

### 4.5–4.7 Security, installation and challenges
Web access and refresh tokens are held in memory in web-dashboard/src/api.ts, not written there to browser localStorage. Native token storage uses SecureStore. See NFR-04/05 for TLS and consent. Email OTP is implemented; SMS is not. The current default reminder policy is four calendar months with month-end adjustment and Colombo business dates; check environment overrides. Clinical sign-off is pending. Reminders are not medical clearance.

Local installation: install compatible Node/npm, PostgreSQL and matching PostGIS binaries. Use a clean database and configure local environment files from each example. Set database connection, authentication secrets, mail, allowed origins and Maps keys privately. In backend run npm ci, npm run migrate, npm run dev (port 4000). In web-dashboard run npm ci and npm run dev; Vite proxies /api. In mobile-app run npm ci and npm run web or npx expo start. A phone needs a reachable API host. Native Firebase requires platform configuration, credentials and a rebuilt native application. For production, build the dashboard and API, configure HTTPS, restricted database access, backups and monitoring. These are deployment requirements, not evidence of a public release.

Challenges: Missing PostGIS binaries initially blocked migration 019; a later disposable-database run verified spatial support. Retired mock tests were rewritten for authenticated request APIs. A destination-only Maps URL could select the wrong starting point; both actions now request a fresh origin. Separating arrival from collection prevents false donation records. [TEAM CONFIRM] Mention merge conflicts or scheduling causes only with records.

## Chapter 5 — verification and evaluation
Local checks on 15 December 2026. Preserve earlier results only with their original dates. Do not add overlapping suite totals.
- TS-09: PASS, mobile-app/tests/requests.test.cjs, 7/7. Updated authenticated service and hook tests include invalid responses, blocked acceptance, directions and coordinator actions. TS-08 is separate.
- TS-10: PASS, web-dashboard/tests/api.test.mjs, 17/17. Dashboard npm test passed. Mobile npm test passed 119/119 including TS-09.
- IT-01: backend npm run test:auth printed “246 security and integration checks passed.” The PowerShell invocation returned exit code 1. Record the assertion count and flag the run for a clean rerun before marking the whole command passed. Do not reuse 137/137 as current.
- Backend npm run test:matching and npm run test:postgis both passed on disposable databases. Scope includes multi-group delivery, out-of-range exclusion, notification dismissal, home-pin changes, 7 km inclusion/exclusion, coordinate validation, precise spatial boundary checks, GiST plan and calendar/timezone cases.
- E2E-01: Staff sign-in, forced password change and inventory save: scripted; confirm current full browser result and reload saved stock.
- E2E-02: Pending request and pre-approval isolation: backend matching integration evidence; confirm dashboard-to-donor browser run separately.
- E2E-03: Cross-bank isolation: verify a second bank cannot read or modify restricted records; attach explicit denial evidence before marking browser pass.
- E2E-04: Approved matching delivery passed backend integration. Mobile Chrome test demonstrated visibility with simulated API responses, not a live dashboard connection.
- E2E-05: Correct expected result: acceptance → attendance confirmation → arrival → actual collection → progress; fulfilled when shared target reached. No automatic available-stock increase. Matching integration passed; full browser journey not reverified here.
- E2E-06: Private health alert should show only a generic preview and permit authorised detail access. Private-message retention covered; a complete sender/recipient/outsider browser run remains unconfirmed.
- Previous mobile Chrome activity regression passed with simulated APIs, GPS and Maps. No standalone evidence for exhaustive request validation or every priority ordering. Boundary tests now exist. Do not label simulated tests as live FCM or GPS evidence.

### 5.4–5.5 Feedback and metrics
Observed development feedback concerned address search, confusing dashboard labels and incorrect Directions origins. Changes included search improvements, simpler sidebar wording and fresh device coordinates. This is development feedback, not formal UAT. [TEAM CONFIRM] Provide participant roles/count, consent, date, device, task list, unassisted completions, failed steps, comments and retest evidence. Suggested tasks: register, find a bank, submit/approve an appeal, respond, review history. Completion = successful unassisted attempts / total assigned attempts × 100. Without data state “80% target not evaluated.” No measured 95% matching accuracy, 95% push delivery, full API latency or physical Android result. See Table 3 for browser and spatial evidence.

### 5.6 Objectives in template order
1. Mobile app: implemented across core screens; physical-device validation outstanding.
2. Blood-group verification: implemented submission, validation and administrative review. Achieved at feature level; no clinical accreditation claimed.
3. Hospital dashboard: inventory and requests implemented; complete browser lifecycle pending reconfirmation.
4. Matching: implemented and integration-tested with PostGIS; 95% population accuracy unmeasured.
5. Notifications: persistent inbox and native push integration implemented; partial pending live delivery.
6. History and eligibility: API-backed history and calendar logic implemented; policy approval pending.
7. Administrator dashboard: institution, account and request review implemented; feature-level objective met.
8. Security and scalability: controls and spatial tests demonstrated; partial pending broader load and deployment validation.

## Chapter 6 — project management
### 6.1–6.2 Gantt inputs and iterations
Use these dated Git milestones as diamonds in the actual timeline, not invented continuous effort bars. Add planned bars only from the approved schedule. The first and last observed dates span 116 elapsed days (16 weeks and 4 days); this is not proof of a deadline overrun. The draft mentions 15 weeks but shows 12. [TEAM CONFIRM] Establish the approved start, finish and baseline before calculating variance.

| Date 2026 | Evidence | Actual milestone |
|---|---|---|
| Aug 21 | 5ce010c | Repository scaffold |
| Aug 26 | 7fc94bd | Initial relational schema |
| Oct 2–9 | 8b9a098, 2a99290, 627110a, 4d30393 | Validation, email, mobile authentication and navigation |
| Oct 16–22 | 2d257c0, 39fad48, 26afb54 | Administration and onboarding |
| Oct 31–Nov 5 | f30022b, 95cb003, 98756b8 | Real profile data, inbox UI, stock and donation schema |
| Nov 15–25 | 1f03d0b, d5eda06, 10b14e6 | Bank directory, fixtures, map selection and directions |
| Dec 10–14 | 8bd1e5c, 7699e6b, 062b3d9, 7e1b3be | Suspension review, multiple blood groups, home pins and dashboard redesign |
| Dec 15 | 9eae88b and local tests | Spatial matching, date rules and integration verification |

Describe these as implementation phases unless formal sprints were recorded. Compared with the proposal, email replaced SMS OTP; spatial matching progressed from numeric distance calculations to PostGIS. Additional work included separate visit outcomes, notification dismissal and better location confirmation. Live push and formal user evaluation remain open.

### 6.3–6.4 Collaboration and tracking
Repository: https://github.com/snadun319-netizen/BloodLink . Local HEAD history contains 56 merge commits matching “Merge pull request #”. This is not the full GitHub PR count or a review count. Examples: PR #64 authentication and #67 design system. GitHub Actions defines automated checks on pushes and PRs to main/develop. [TEAM CONFIRM] Record total merged PRs from GitHub, actual review submissions/approvals from review histories, date and branch scope. Capture a PR showing changed files, discussion, reviewer and checks, plus actual issue/board history. Git proves milestones, not weekly meetings or a particular planning tool.

### 6.5 Contribution table — proposed wording from supplied allocation
Confirm with each member; these are module descriptions, not claims of exclusive authorship. Pair each row with a specific diff and PR.
- M.A.K.C. Mallikaarachchi / 22CSE0587: registration, authentication, administrative approval interfaces and institutional stock/request workflows. Evidence: mobile-app/src/screens/LoginScreen.tsx, CreateAccountStep1Screen.tsx through Step4, web-dashboard/src/App.tsx and src/institution/InstitutionPortal.tsx. Inspect 39fad48 and PR #64.
- R.M.I. Hasanjali / 22CSE0588: donor home summary, request cards, response handling and mission screens. Evidence: mobile-app/src/screens/HomeScreen.tsx and mobile-app/src/requests/; inspect d6b18ab.
- K.M. Wijerathna / 22CSE0355: profile presentation, donation history and notification views. Evidence: mobile-app/src/profile/, src/history/ and src/notifications/; inspect 2ef033a.
- E.M.N.S. Abeyrathna / 22CSE0382: bank listing, distance, stock and call actions. Evidence: mobile-app/src/banks/; inspect 1f03d0b. Confirm later map work separately.

### 6.6 Risk outcomes
- Scope: history, inbox and PostGIS implemented; SMS and live push validation remain open.
- Location: radius boundary, pin movement and spatial-index tests passed. Field GPS accuracy remains unverified.
- Uneven contribution: ownership and changes are traceable; no evidence establishes equal workload. Confirm actual reassignment or peer review.
- Delay: core features reached integration testing; original schedule variance unknown. PostGIS setup initially blocked database tests.
- API limits/cost: synthetic tests reduce dependency on live services. No verified expenditure, quota incident or cost saving. Confirm billing records.

### 6.7 Adjacent AI disclosure if applicable
Codex assisted implementation, troubleshooting, test execution and report evidence extraction. ChatGPT is intended for report drafting. Describe actual human checks against diffs, test logs and source documents, and disclose other tools under university rules. Do not claim review that has not occurred.

## Chapter 7 — suggested text
### 7.1 Summary
BloodLink connects donors, institutions and administrators through a mobile application, two role-specific web portals and a shared API. Institutions can report inventory and submit appeals. After approval, the system uses verified blood groups, availability, consent and geographic proximity to identify relevant donors. Separating responses, visits and collections keeps the donation record distinct from a promise to attend. The prototype demonstrates this coordination workflow without claiming national deployment.

### 7.2 Objectives
The project delivered the main donor and institutional workflows, including verification, request approval, spatial matching, persistent notifications and donation history. Chapter 5 provides automated evidence for the client features, matching rules and spatial boundaries. Live notification delivery, measured usability, production capacity and clinical approval remain outside the demonstrated results.

### 7.3–7.4 Necessary consistency corrections
Remove statements that PostGIS, history, inbox and native push code are absent. Future work should prioritise physical-device and live delivery tests, end-to-end latency, formal usability trials, clinical review and operational recovery exercises. Do not claim national-system integration or proven regulatory compliance.

### 7.5 Lessons
A saved home position answers who is near an appeal; the current device position answers how to get there. Treating them separately improved navigation and protected the matching address. Similarly, recording attendance separately from collection preserved the meaning of donation history. Disposable databases exposed missing dependencies before deployment. For future iterations, agree API contracts, acceptance criteria and evidence responsibilities early, then retain test outputs alongside each milestone.

## References — IEEE starting entries
Use citation numbers in order of first mention. Verify external pages and enter real access dates before submission. Cite the supplied proposal using its exact author list, title, institution and year. Do not invent publication dates.
[1] BloodLink project team, “BloodLink,” GitHub, source code, revision cd86781 and local working changes, Dec. 15, 2026. [Online]. Available: https://github.com/snadun319-netizen/BloodLink (architecture, implementation and tests).
[2] PostGIS Project, “ST_DWithin,” PostGIS Manual. [Online]. Available: https://postgis.net/docs/ST_DWithin.html (spatial matching).
[3] Google, “Get Started with Google Maps URLs,” Google Maps Platform. [Online]. Available: https://developers.google.com/maps/documentation/urls/get-started (directions).
[4] National Blood Transfusion Service, Sri Lanka, “Donate Blood.” [Online]. Available: https://nbts.health.gov.lk/donate-blood/ (minimum interval; calendar implementation is the project interpretation).
[5] Google, “Firebase Cloud Messaging,” Firebase Documentation. [Online]. Available: https://firebase.google.com/docs/cloud-messaging (push design).
[6] Expo, “Location,” Expo Documentation. [Online]. Available: https://docs.expo.dev/versions/latest/sdk/location/ (foreground location).
[7] OWASP Foundation, “Password Storage Cheat Sheet,” OWASP Cheat Sheet Series. [Online]. Available: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html (password storage rationale).

## Appendices — attach actual evidence and cross-reference
A. Architecture diagram above, ER model and sequence: submit → approve → match → notify → accept → confirm → arrive → collect → update history. Refer from 3.5–3.7.
B. Detailed scenarios, preconditions, expected/actual results, build, date, logs and spatial plan. Refer from 5.3.
C. Installation steps above, role-based walkthrough and troubleshooting. Refer from 4.6.
D. Redacted registration, home, request, mission, selected bank, inbox, history, stock and approval screenshots. Inspect .qa-private/mobile-map-review, .qa-private/bank-dashboard-review and .qa-private/super-admin-review locally. Do not upload entire private folders, secrets, donor records or exact home coordinates. Refer from 4.4.
E. Actual Gantt, PR screenshots, review comments, CI runs and contribution evidence. Refer from 6.1–6.5.


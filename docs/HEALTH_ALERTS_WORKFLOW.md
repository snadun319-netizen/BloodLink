# BloodLink – Donor Health Alert, Medical History & Approval Review Workflow

## 1. Clinical Safety Principles

- BloodLink is a **coordination platform**, not a diagnostic medical system. Final clinical screening, confirmatory testing, and donation eligibility decisions remain the responsibility of qualified blood-bank personnel.
- An **initial or reactive screening result** is never presented as a confirmed diagnosis.
- Issuing a health alert **never automatically suspends** a donor account or creates a permanent deferral.
- Only clinically authorized deferrals (`donor_health_restrictions`: `temporary_deferral` or `permanent_deferral`) block request approval, attendance confirmation, or collection.
- Blood-unit quarantine, testing, and release remain governed by the blood bank's clinical procedures and never depend on whether the donor opened a BloodLink notification.

---

## 2. Database Schema (`database/migration_022_health_alerts_extended.sql`)

- **`health_alerts` (extended):** Adds `donation_id`, `severity` (`Critical`, `High`, `Moderate`, `Informational`), `finding_category`, `screening_status`, `recommended_actions`, `follow_up_instructions`, `contact_details`, `effective_date`, `review_date`, `alert_status` (`Draft`, `Pending approval`, `Published`, `Follow-up in progress`, `Resolved`, `Corrected`, `Withdrawn`), `approved_by`, `approved_at`, `acknowledgement_status`, `acknowledged_at`, `resolution_notes`, `resolved_by`, `resolved_at`, `updated_at`.
- **`donor_health_restrictions`:** Stores clinically authorized temporary/permanent deferrals linked to the issuing institution and optional alert, with `effective_date`, `review_date`, `status` (`active`, `lifted`, `expired`), and audit metadata.
- **`health_alert_events`:** Append-only lifecycle history (`created`, `published`, `viewed`, `acknowledged`, `updated`, `corrected`, `withdrawn`, `resolved`, `restriction_created`, `restriction_lifted`).
- **`request_response_reviews`:** Stores institution review decisions (`approved`, `rejected`, `review_requested`) and eligibility snapshots on donor request responses.

---

## 3. Cross-Institution & Role-Based Access Control

- **Any approved institution** can issue a health alert for a donor whose donation or visit occurred at that institution, regardless of the donor's registered home district (e.g., a Negombo donor donating at Colombo).
- **Issuing institution only:** Only the issuing institution can view full clinical `message` text, update follow-up status, withdraw/correct alerts, lift its clinical deferrals, or inspect `health_alert_events`.
- **Other participating institutions:** During blood-request donor review (`GET /api/requests/:id/donors/:donorId/review`), other institutions see global donation totals, `days_since_last_donation` (`Asia/Colombo`), alert counts, and **active clinically authorized deferrals**, without exposing another institution's raw clinical notes.
- **Donors:** Can view their own published/historical alerts (`GET /api/donors/me/health-alerts`, `GET /api/notifications/:id/health-message`) and record receipt acknowledgement (`POST /api/donors/me/health-alerts/:id/acknowledge`). Donors cannot silently delete or dismiss official health-alert records.
- **Super Admin:** Audited oversight summary via `GET /api/admin/health-alerts`.

---

## 4. API Endpoints

- **Institution (`/api/institution/...`):**
  - `GET /health-alerts` — List institution's issued alerts with acknowledgement, push status, and linked restriction.
  - `GET /health-alerts/recipients` — List eligible donors (donations/visits at this institution or same-district blood bank) and their completed donations at this institution.
  - `POST /health-alerts` — Create draft, pending, or published alert (with optional clinically authorized deferral).
  - `PATCH /health-alerts/:id` — Approve/publish, update follow-up/resolve, correct, withdraw, or lift restriction (issuing institution only).
  - `GET /health-alerts/:id/events` — Append-only event history (issuing institution only).
- **Request Donor Review (`/api/requests/...`):**
  - `GET /:id/donors/:donorId/review` — Full Donor Review Panel (donor info, global completed donation summary, `Asia/Colombo` days since last donation, safety/alert summary, active deferrals, backend eligibility).
  - `POST /:id/donors/:donorId/review` — Record `approved`, `rejected` (reason required), or `review_requested`; blocks `approved` (`409`) if an active clinical deferral or enforced interval applies.
- **Donor (`/api/donors/me/...` & `/api/notifications/...`):**
  - `GET /donors/me/health-alerts` & `GET /donors/me/health-alerts/:id`
  - `POST /donors/me/health-alerts/:id/acknowledge`
  - `GET /notifications/:id/health-message`
- **Admin (`/api/admin/health-alerts`):** Audited oversight list.

---

## 5. Push Notification Privacy

When a health alert is published, the queued notification and FCM push use a **generic** message (`"BloodLink: You have received an important confidential health message. Please sign in to view it."`) containing zero disease names, screening results, or private clinical notes. If push delivery fails, the health alert remains stored and accessible in the donor's inbox and Profile Health Alerts section.

---

## 6. Testing

Run from `backend/`:
```sh
npm run test:health-alerts
npm test
```

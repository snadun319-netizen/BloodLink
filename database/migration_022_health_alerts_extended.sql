-- Extend health_alerts for structured screening follow-up, severity, acknowledgement, and resolution.
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS donation_id INTEGER REFERENCES donations(id) ON DELETE SET NULL;
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS severity TEXT NOT NULL DEFAULT 'Informational'
  CHECK (severity IN ('Critical', 'High', 'Moderate', 'Informational'));
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS finding_category VARCHAR(100) NOT NULL DEFAULT 'General follow-up';
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS screening_status TEXT NOT NULL DEFAULT 'Initial screening result'
  CHECK (screening_status IN (
    'Initial screening result',
    'Reactive / concerning screening result',
    'Confirmatory testing required',
    'Clinically confirmed finding',
    'Temporary donation deferral',
    'Permanent donation deferral',
    'Resolved follow-up'
  ));
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS recommended_actions TEXT NOT NULL DEFAULT '';
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS follow_up_instructions TEXT NOT NULL DEFAULT '';
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS contact_details VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS effective_date DATE;
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS review_date DATE;
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS alert_status TEXT NOT NULL DEFAULT 'Published'
  CHECK (alert_status IN ('Draft', 'Pending approval', 'Published', 'Follow-up in progress', 'Resolved', 'Corrected', 'Withdrawn'));
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ;
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS acknowledgement_status TEXT NOT NULL DEFAULT 'Unacknowledged'
  CHECK (acknowledgement_status IN ('Unacknowledged', 'Acknowledged'));
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS resolution_notes TEXT NOT NULL DEFAULT '';
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE health_alerts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS health_alerts_donor_idx ON health_alerts(donor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS health_alerts_donation_idx ON health_alerts(donation_id);
CREATE INDEX IF NOT EXISTS health_alerts_status_idx ON health_alerts(alert_status, severity);

-- Clinically authorized donation restrictions (separate from unconfirmed screening alerts).
CREATE TABLE IF NOT EXISTS donor_health_restrictions (
  id SERIAL PRIMARY KEY,
  donor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  health_alert_id INTEGER REFERENCES health_alerts(id) ON DELETE SET NULL,
  organization_id INTEGER NOT NULL REFERENCES organizations(id),
  restriction_type TEXT NOT NULL CHECK (restriction_type IN ('temporary_deferral', 'permanent_deferral')),
  reason VARCHAR(500) NOT NULL CHECK (length(BTRIM(reason)) BETWEEN 1 AND 500),
  effective_date DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Colombo')::date,
  review_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'lifted', 'expired')),
  authorized_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  authorized_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lifted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  lifted_at TIMESTAMPTZ,
  lift_reason VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS donor_health_restrictions_active_idx
  ON donor_health_restrictions(donor_id, status, id DESC);

-- Append-only event history for health alerts (creation, approval, view, acknowledgement, correction, withdrawal).
CREATE TABLE IF NOT EXISTS health_alert_events (
  id SERIAL PRIMARY KEY,
  health_alert_id INTEGER NOT NULL REFERENCES health_alerts(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL,
  event_type VARCHAR(64) NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS health_alert_events_alert_idx
  ON health_alert_events(health_alert_id, id DESC);

-- Institution review decisions on donor blood-request responses (approve / reject / review_requested).
CREATE TABLE IF NOT EXISTS request_response_reviews (
  id SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE,
  donor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id INTEGER NOT NULL REFERENCES organizations(id),
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected', 'review_requested')),
  reason VARCHAR(1000) NOT NULL DEFAULT '',
  eligibility_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (request_id, donor_id)
);
CREATE INDEX IF NOT EXISTS request_response_reviews_request_idx
  ON request_response_reviews(request_id, donor_id);

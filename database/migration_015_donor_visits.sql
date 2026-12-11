-- Attendance and clinical collection are separate, auditable events.
CREATE TABLE donor_visits (
  id SERIAL PRIMARY KEY,
  donor_id INTEGER NOT NULL REFERENCES users(id),
  organization_id INTEGER NOT NULL REFERENCES organizations(id),
  request_id INTEGER REFERENCES blood_requests(id),
  status TEXT NOT NULL CHECK (status IN ('confirmed','arrived','not_collected','no_show','collected','cancelled')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  creation_key UUID NOT NULL UNIQUE,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  arrived_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (status NOT IN ('arrived','collected','not_collected') OR arrived_at IS NOT NULL)
);
CREATE UNIQUE INDEX donor_visit_request_unique ON donor_visits(request_id,donor_id) WHERE request_id IS NOT NULL;
CREATE UNIQUE INDEX donor_visit_open_unique ON donor_visits(donor_id,organization_id) WHERE status IN ('confirmed','arrived');
CREATE INDEX donor_visits_institution ON donor_visits(organization_id,donor_id,id DESC);
CREATE TABLE donor_visit_events (
  id SERIAL PRIMARY KEY,
  visit_id INTEGER NOT NULL REFERENCES donor_visits(id),
  status TEXT NOT NULL CHECK (status IN ('confirmed','arrived','not_collected','no_show','collected','cancelled')),
  actor_id INTEGER NOT NULL REFERENCES users(id),
  operation_key UUID NOT NULL UNIQUE,
  collection_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((status='collected') = (collection_date IS NOT NULL))
);
ALTER TABLE donations ADD COLUMN visit_id INTEGER UNIQUE REFERENCES donor_visits(id);
ALTER TABLE donations ADD COLUMN blood_group TEXT CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-'));
-- Existing donation and inventory records are deliberately preserved.

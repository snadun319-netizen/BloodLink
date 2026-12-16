-- Blood Camp Announcements: separate from blood requests and private health alerts.

CREATE TABLE IF NOT EXISTS blood_camp_flyers (
  id UUID PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  content BYTEA NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 5242880),
  scan_status TEXT NOT NULL DEFAULT 'clean',
  scanned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS blood_camp_flyers_org_idx ON blood_camp_flyers(organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS blood_camps (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  published_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  cancelled_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  title VARCHAR(150) NOT NULL CHECK (length(BTRIM(title)) BETWEEN 1 AND 150),
  event_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  venue_name VARCHAR(150) NOT NULL CHECK (length(BTRIM(venue_name)) BETWEEN 1 AND 150),
  venue_address VARCHAR(300) NOT NULL CHECK (length(BTRIM(venue_address)) BETWEEN 1 AND 300),
  district VARCHAR(50) NOT NULL CHECK (length(BTRIM(district)) BETWEEN 1 AND 50),
  latitude NUMERIC(10, 7) NOT NULL CHECK (latitude BETWEEN 5.5 AND 10.2),
  longitude NUMERIC(10, 7) NOT NULL CHECK (longitude BETWEEN 79.2 AND 82.2),
  location geography(Point, 4326),
  description VARCHAR(500) NOT NULL CHECK (length(BTRIM(description)) BETWEEN 1 AND 500),
  targeting_mode TEXT NOT NULL CHECK (targeting_mode IN ('district', 'radius')),
  target_district VARCHAR(50),
  radius_km NUMERIC(5, 2) CHECK (radius_km IS NULL OR radius_km IN (5, 10, 20, 50)),
  flyer_id UUID REFERENCES blood_camp_flyers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Published', 'Cancelled', 'Completed')),
  recipient_count INTEGER NOT NULL DEFAULT 0 CHECK (recipient_count >= 0),
  published_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  cancellation_reason VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time),
  CHECK (
    (targeting_mode = 'district' AND target_district IS NOT NULL AND length(BTRIM(target_district)) > 0 AND radius_km IS NULL)
    OR (targeting_mode = 'radius' AND radius_km IS NOT NULL)
  )
);

CREATE OR REPLACE FUNCTION sync_blood_camp_location() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.location := ST_SetSRID(ST_MakePoint(NEW.longitude::double precision, NEW.latitude::double precision), 4326)::geography;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_blood_camp_location ON blood_camps;
CREATE TRIGGER trg_blood_camp_location
  BEFORE INSERT OR UPDATE OF latitude, longitude ON blood_camps
  FOR EACH ROW EXECUTE FUNCTION sync_blood_camp_location();

CREATE INDEX IF NOT EXISTS blood_camps_org_idx ON blood_camps(organization_id, id DESC);
CREATE INDEX IF NOT EXISTS blood_camps_location_gist ON blood_camps USING gist(location);
CREATE INDEX IF NOT EXISTS blood_camps_status_date_idx ON blood_camps(status, event_date);

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS blood_camp_id INTEGER REFERENCES blood_camps(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS notifications_camp_donor_unique
  ON notifications(blood_camp_id, donor_id, kind) WHERE blood_camp_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS notifications_camp_idx
  ON notifications(blood_camp_id) WHERE blood_camp_id IS NOT NULL;

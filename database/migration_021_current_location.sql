CREATE TABLE donor_current_locations (
 donor_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 consented boolean NOT NULL DEFAULT false,
 location geography(Point,4326),
 accuracy_m double precision,
 observed_at timestamptz,
 expires_at timestamptz,
 CHECK (accuracy_m IS NULL OR (accuracy_m >= 0 AND accuracy_m <= 100)),
 CHECK (expires_at IS NULL OR expires_at > observed_at)
);
CREATE INDEX donor_current_locations_gist ON donor_current_locations USING gist(location);
CREATE OR REPLACE FUNCTION donor_matching_location(donor bigint, home geography, confirmed timestamptz)
RETURNS geography LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT location FROM donor_current_locations
 WHERE donor_id=donor AND consented AND observed_at<=NOW() AND expires_at>NOW()),
 CASE WHEN confirmed IS NOT NULL THEN home END)
$$;

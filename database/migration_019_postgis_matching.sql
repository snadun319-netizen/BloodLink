SET LOCAL statement_timeout = '5min';

CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE donor_profiles
  ADD COLUMN IF NOT EXISTS location geography(Point, 4326);

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS location geography(Point, 4326);

CREATE OR REPLACE FUNCTION bloodlink_sync_geography_point()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.latitude IS NOT NULL
    AND NEW.longitude IS NOT NULL
    AND NEW.latitude BETWEEN -90 AND 90
    AND NEW.longitude BETWEEN -180 AND 180 THEN
    NEW.location := ST_SetSRID(
      ST_MakePoint(NEW.longitude::double precision, NEW.latitude::double precision),
      4326
    )::geography;
  ELSE
    NEW.location := NULL;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sync_donor_geography ON donor_profiles;
CREATE TRIGGER sync_donor_geography
BEFORE INSERT OR UPDATE OF latitude, longitude ON donor_profiles
FOR EACH ROW EXECUTE FUNCTION bloodlink_sync_geography_point();

DROP TRIGGER IF EXISTS sync_organization_geography ON organizations;
CREATE TRIGGER sync_organization_geography
BEFORE INSERT OR UPDATE OF latitude, longitude ON organizations
FOR EACH ROW EXECUTE FUNCTION bloodlink_sync_geography_point();

UPDATE donor_profiles
SET location = ST_SetSRID(
  ST_MakePoint(longitude::double precision, latitude::double precision),
  4326
)::geography
WHERE latitude IS NOT NULL
  AND longitude IS NOT NULL
  AND latitude BETWEEN -90 AND 90
  AND longitude BETWEEN -180 AND 180
  AND location IS NULL;

UPDATE organizations
SET location = ST_SetSRID(
  ST_MakePoint(longitude::double precision, latitude::double precision),
  4326
)::geography
WHERE latitude IS NOT NULL
  AND longitude IS NOT NULL
  AND latitude BETWEEN -90 AND 90
  AND longitude BETWEEN -180 AND 180
  AND location IS NULL;

CREATE INDEX IF NOT EXISTS donor_profiles_location_gist
  ON donor_profiles USING GIST (location);

CREATE INDEX IF NOT EXISTS organizations_location_gist
  ON organizations USING GIST (location);

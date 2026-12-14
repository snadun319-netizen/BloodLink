SET LOCAL statement_timeout = '5min';

CREATE TABLE donor_bank_distances (
  donor_id integer NOT NULL REFERENCES donor_profiles(user_id) ON DELETE CASCADE,
  organization_id integer NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  distance_km double precision NOT NULL CHECK (distance_km >= 0),
  PRIMARY KEY (donor_id, organization_id)
);
CREATE INDEX donor_bank_radius ON donor_bank_distances(organization_id, distance_km);

CREATE FUNCTION bloodlink_distance_km(numeric, numeric, numeric, numeric)
RETURNS double precision LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT 6371 * acos(least(1.0, greatest(-1.0,
    sin(radians($1::float8))*sin(radians($3::float8)) +
    cos(radians($1::float8))*cos(radians($3::float8))*cos(radians(($2-$4)::float8)))))
$$;

-- Serialize pin edits on both sides so simultaneous edits use the latest pair.
CREATE FUNCTION lock_distance_updates() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(178442362);
  RETURN NULL;
END $$;
CREATE TRIGGER lock_donor_pin BEFORE INSERT OR UPDATE OF latitude, longitude ON donor_profiles
FOR EACH STATEMENT EXECUTE FUNCTION lock_distance_updates();
CREATE TRIGGER lock_institution_pin BEFORE INSERT OR UPDATE OF latitude, longitude ON organizations
FOR EACH STATEMENT EXECUTE FUNCTION lock_distance_updates();

CREATE FUNCTION refresh_bank_distances() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.latitude IS NOT DISTINCT FROM OLD.latitude
    AND NEW.longitude IS NOT DISTINCT FROM OLD.longitude THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'organizations' THEN
    DELETE FROM donor_bank_distances WHERE organization_id = NEW.id;
    INSERT INTO donor_bank_distances
      SELECT d.user_id, NEW.id, bloodlink_distance_km(d.latitude,d.longitude,NEW.latitude,NEW.longitude)
      FROM donor_profiles d WHERE NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL
      AND d.latitude IS NOT NULL AND d.longitude IS NOT NULL;
  ELSE
    DELETE FROM donor_bank_distances WHERE donor_id = NEW.user_id;
    INSERT INTO donor_bank_distances
      SELECT NEW.user_id, o.id, bloodlink_distance_km(NEW.latitude,NEW.longitude,o.latitude,o.longitude)
      FROM organizations o WHERE NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL
      AND o.latitude IS NOT NULL AND o.longitude IS NOT NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER refresh_donor_distances AFTER INSERT OR UPDATE OF latitude, longitude ON donor_profiles
FOR EACH ROW EXECUTE FUNCTION refresh_bank_distances();
CREATE TRIGGER refresh_institution_distances AFTER INSERT OR UPDATE OF latitude, longitude ON organizations
FOR EACH ROW EXECUTE FUNCTION refresh_bank_distances();

INSERT INTO donor_bank_distances
SELECT d.user_id, o.id, bloodlink_distance_km(d.latitude,d.longitude,o.latitude,o.longitude)
FROM donor_profiles d CROSS JOIN organizations o
WHERE d.latitude IS NOT NULL AND d.longitude IS NOT NULL AND o.latitude IS NOT NULL AND o.longitude IS NOT NULL;

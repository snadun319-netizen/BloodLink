-- Existing coordinates remain unchanged and unconfirmed until the donor confirms.
ALTER TABLE donor_profiles ADD COLUMN IF NOT EXISTS home_location_confirmed_at TIMESTAMPTZ;

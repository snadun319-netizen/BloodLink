SET LOCAL statement_timeout = '5min';

-- Task 1: Track ClamAV malware scan state on uploaded verification documents
ALTER TABLE verification_documents
  ADD COLUMN IF NOT EXISTS scan_status TEXT NOT NULL DEFAULT 'clean',
  ADD COLUMN IF NOT EXISTS scanned_at TIMESTAMPTZ;

-- Task 3: Mandatory Administrator TOTP MFA & single-use hashed recovery codes
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mfa_secret TEXT,
  ADD COLUMN IF NOT EXISTS mfa_enrolled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS mfa_last_used_step BIGINT;

CREATE TABLE IF NOT EXISTS admin_mfa_recovery_codes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS admin_mfa_recovery_codes_user_idx
  ON admin_mfa_recovery_codes(user_id) WHERE used_at IS NULL;

CREATE TABLE IF NOT EXISTS mfa_challenges (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('login', 'enroll')),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS mfa_challenges_user_idx
  ON mfa_challenges(user_id, expires_at);

-- Task 4: Granular PDPA consent preferences, deletion requests & retention job audit
ALTER TABLE donor_profiles
  ADD COLUMN IF NOT EXISTS consent_version TEXT NOT NULL DEFAULT '2026-12-v1',
  ADD COLUMN IF NOT EXISTS location_consent BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS matching_consent BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS emergency_notifications_consent BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS communications_consent BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS data_processing_consent BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS donor_deletion_requests (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'rejected')),
  reason TEXT,
  retained_records_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  deleted_records_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS donor_deletion_requests_user_idx
  ON donor_deletion_requests(user_id, requested_at DESC);

CREATE TABLE IF NOT EXISTS retention_cleanup_runs (
  id SERIAL PRIMARY KEY,
  dry_run BOOLEAN NOT NULL DEFAULT false,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

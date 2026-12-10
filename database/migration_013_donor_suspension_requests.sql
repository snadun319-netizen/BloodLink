CREATE TABLE donor_suspension_requests (
  id SERIAL PRIMARY KEY,
  donor_id INTEGER NOT NULL REFERENCES users(id),
  organization_id INTEGER NOT NULL REFERENCES organizations(id),
  requested_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  donor_district VARCHAR(50) NOT NULL CHECK (LENGTH(BTRIM(donor_district)) > 0),
  reason VARCHAR(500) NOT NULL CHECK (LENGTH(BTRIM(reason)) > 0),
  approval_status TEXT NOT NULL DEFAULT 'Pending' CHECK (approval_status IN ('Pending', 'Approved', 'Rejected')),
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  review_reason VARCHAR(2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  CHECK ((approval_status = 'Pending' AND reviewed_at IS NULL AND reviewed_by IS NULL)
    OR (approval_status <> 'Pending' AND reviewed_at IS NOT NULL)),
  CHECK (approval_status <> 'Rejected' OR (review_reason IS NOT NULL AND LENGTH(BTRIM(review_reason)) > 0))
);
CREATE UNIQUE INDEX donor_suspension_one_pending ON donor_suspension_requests(donor_id) WHERE approval_status = 'Pending';
CREATE INDEX donor_suspension_review_queue ON donor_suspension_requests(approval_status, id DESC);
CREATE INDEX donor_suspension_bank_history ON donor_suspension_requests(organization_id, donor_id, id DESC);

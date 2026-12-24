-- Zonbify indexes: Privacy request indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS data_requests_user_created_idx
  ON data_requests (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS data_requests_scheduled_idx
  ON data_requests (status, scheduled_for) WHERE status IN ('scheduled', 'processing');

CREATE UNIQUE INDEX IF NOT EXISTS data_requests_one_open_deletion_idx
  ON data_requests (user_id)
  WHERE request_type = 'deletion' AND status IN ('pending_confirmation', 'scheduled', 'processing');

COMMIT;

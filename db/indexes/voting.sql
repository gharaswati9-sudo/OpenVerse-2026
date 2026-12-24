-- Zonbify indexes: Vote, result and adjustment indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS votes_submission_idx ON votes (submission_id);

CREATE INDEX IF NOT EXISTS result_adjustments_result_idx
  ON result_adjustments (quest_result_id, created_at ASC);

COMMIT;

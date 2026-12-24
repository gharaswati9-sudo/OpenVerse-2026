-- Zonbify indexes: Submission and review indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS idx_quest_submissions_quest_status ON quest_submissions(quest_instance_id, status);

CREATE INDEX IF NOT EXISTS idx_submission_reviews_submission ON submission_reviews(submission_id, created_at DESC);

COMMIT;

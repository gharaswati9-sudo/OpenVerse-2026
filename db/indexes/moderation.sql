-- Zonbify indexes: Moderation case, action and appeal indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS moderation_cases_status_priority_idx
  ON moderation_cases (status, priority, created_at DESC);

CREATE INDEX IF NOT EXISTS moderation_cases_target_idx
  ON moderation_cases (target_type, target_id);

CREATE INDEX IF NOT EXISTS moderation_cases_assigned_idx
  ON moderation_cases (assigned_to, status);

CREATE INDEX IF NOT EXISTS moderation_actions_case_idx
  ON moderation_actions (case_id, created_at DESC);

CREATE INDEX IF NOT EXISTS moderation_actions_actor_idx
  ON moderation_actions (actor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS moderation_actions_target_user_idx
  ON moderation_actions (target_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS moderation_actions_created_idx
  ON moderation_actions (created_at DESC);

CREATE INDEX IF NOT EXISTS appeals_status_created_idx
  ON appeals (status, created_at DESC);

CREATE INDEX IF NOT EXISTS appeals_user_idx
  ON appeals (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS appeals_case_idx
  ON appeals (case_id) WHERE case_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS appeals_one_open_per_action_idx
  ON appeals (action_id) WHERE status IN ('open', 'reviewing');

COMMIT;

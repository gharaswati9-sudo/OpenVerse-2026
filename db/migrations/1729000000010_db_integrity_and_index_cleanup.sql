-- Migration 10: database integrity and index cleanup
-- Up Migration

BEGIN;

-- ---------------------------------------------------------------------------
-- Constraints
-- ---------------------------------------------------------------------------
ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_role_check;
ALTER TABLE team_members ADD CONSTRAINT team_members_role_check
  CHECK (role IN ('leader', 'member'));

ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_metadata_object;
ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_metadata_object
  CHECK (jsonb_typeof(metadata) = 'object');

ALTER TABLE job_outbox DROP CONSTRAINT IF EXISTS job_outbox_payload_object;
ALTER TABLE job_outbox ADD CONSTRAINT job_outbox_payload_object
  CHECK (jsonb_typeof(payload) = 'object');

ALTER TABLE quest_amendments DROP CONSTRAINT IF EXISTS quest_amendments_changes_object;
ALTER TABLE quest_amendments ADD CONSTRAINT quest_amendments_changes_object
  CHECK (jsonb_typeof(changes) = 'object');

ALTER TABLE vote_eligibility_snapshots DROP CONSTRAINT IF EXISTS vote_eligibility_snapshots_snapshot_object;
ALTER TABLE vote_eligibility_snapshots ADD CONSTRAINT vote_eligibility_snapshots_snapshot_object
  CHECK (jsonb_typeof(snapshot) = 'object');

ALTER TABLE quest_results DROP CONSTRAINT IF EXISTS quest_results_ranking_array;
ALTER TABLE quest_results ADD CONSTRAINT quest_results_ranking_array
  CHECK (jsonb_typeof(ranking) = 'array');

ALTER TABLE quest_results DROP CONSTRAINT IF EXISTS quest_results_reward_object;
ALTER TABLE quest_results ADD CONSTRAINT quest_results_reward_object
  CHECK (jsonb_typeof(reward_allocation) = 'object');

ALTER TABLE result_adjustments DROP CONSTRAINT IF EXISTS result_adjustments_changes_object;
ALTER TABLE result_adjustments ADD CONSTRAINT result_adjustments_changes_object
  CHECK (jsonb_typeof(changes) = 'object');

ALTER TABLE badge_awards DROP CONSTRAINT IF EXISTS badge_awards_evidence_object;
ALTER TABLE badge_awards ADD CONSTRAINT badge_awards_evidence_object
  CHECK (jsonb_typeof(evidence) = 'object');

ALTER TABLE portfolio_items DROP CONSTRAINT IF EXISTS portfolio_items_evidence_object;
ALTER TABLE portfolio_items ADD CONSTRAINT portfolio_items_evidence_object
  CHECK (jsonb_typeof(evidence) = 'object');

ALTER TABLE leaderboard_snapshots DROP CONSTRAINT IF EXISTS leaderboard_snapshots_ranking_array;
ALTER TABLE leaderboard_snapshots ADD CONSTRAINT leaderboard_snapshots_ranking_array
  CHECK (jsonb_typeof(ranking) = 'array');

-- ---------------------------------------------------------------------------
-- Remove redundant indexes and constraints
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS moderation_cases_report_idx;
DROP INDEX IF EXISTS notification_preferences_user_idx;
DROP INDEX IF EXISTS user_privacy_settings_user_id_idx;
DROP INDEX IF EXISTS zone_rules_zone_idx;
DROP INDEX IF EXISTS game_sessions_event_user_idx;
DROP INDEX IF EXISTS idx_votes_quest;
DROP INDEX IF EXISTS idx_quest_amendments_quest;
ALTER TABLE votes DROP CONSTRAINT IF EXISTS votes_quest_instance_id_submission_id_voter_id_key;

-- ---------------------------------------------------------------------------
-- Optimize existing indexes for actual query shapes
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS notifications_user_created_idx;
CREATE INDEX notifications_user_created_idx
  ON notifications (user_id, created_at DESC, id DESC);

DROP INDEX IF EXISTS notifications_user_unread_idx;
CREATE INDEX notifications_user_unread_idx
  ON notifications (user_id, created_at DESC, id DESC) WHERE read_at IS NULL;

DROP INDEX IF EXISTS audit_logs_actor_idx;
CREATE INDEX audit_logs_actor_idx
  ON audit_logs (actor_user_id, created_at DESC, id DESC);

DROP INDEX IF EXISTS audit_logs_created_at_idx;
CREATE INDEX audit_logs_created_at_idx
  ON audit_logs (created_at DESC, id DESC);

DROP INDEX IF EXISTS job_outbox_status_available_idx;
CREATE INDEX job_outbox_status_available_idx
  ON job_outbox (status, available_at, id);

DROP INDEX IF EXISTS zone_posts_zone_created_idx;
CREATE INDEX zone_posts_zone_created_idx
  ON zone_posts (zone_id, pinned DESC, created_at DESC, id DESC)
  WHERE status = 'published';

DROP INDEX IF EXISTS comments_post_created_idx;
CREATE INDEX comments_post_created_idx
  ON comments (post_id, created_at ASC, id ASC)
  WHERE status = 'published';

-- ---------------------------------------------------------------------------
-- Add query-driven indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS votes_submission_idx ON votes (submission_id);
CREATE INDEX IF NOT EXISTS result_adjustments_result_idx
  ON result_adjustments (quest_result_id, created_at ASC);
CREATE INDEX IF NOT EXISTS xp_transactions_source_idx
  ON xp_transactions (source_id, user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS badge_awards_user_source_idx
  ON badge_awards (user_id, source_id, awarded_at DESC);
CREATE INDEX IF NOT EXISTS portfolio_items_user_quest_idx
  ON portfolio_items (user_id, quest_instance_id, submission_id);
CREATE INDEX IF NOT EXISTS appeals_case_idx
  ON appeals (case_id) WHERE case_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Cross-table integrity triggers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_submission_team_quest()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.team_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM teams t
    WHERE t.id = NEW.team_id AND t.quest_instance_id = NEW.quest_instance_id
  ) THEN
    RAISE EXCEPTION 'quest submission team must belong to the same quest'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION assert_vote_submission_quest()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM quest_submissions s
    WHERE s.id = NEW.submission_id AND s.quest_instance_id = NEW.quest_instance_id
  ) THEN
    RAISE EXCEPTION 'vote submission must belong to the same quest'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION assert_game_event_game()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM game_events ge
    WHERE ge.id = NEW.game_event_id AND ge.game_id = NEW.game_id
  ) THEN
    RAISE EXCEPTION 'game event and game must match'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION assert_best_session_match()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.best_session_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM game_sessions s
    WHERE s.id = NEW.best_session_id
      AND s.game_event_id = NEW.game_event_id
      AND s.user_id = NEW.user_id
      AND s.game_id = NEW.game_id
  ) THEN
    RAISE EXCEPTION 'best session must match the score event and user'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS quest_submissions_team_quest_check ON quest_submissions;
CREATE TRIGGER quest_submissions_team_quest_check
BEFORE INSERT OR UPDATE OF team_id, quest_instance_id ON quest_submissions
FOR EACH ROW EXECUTE FUNCTION assert_submission_team_quest();

DROP TRIGGER IF EXISTS votes_submission_quest_check ON votes;
CREATE TRIGGER votes_submission_quest_check
BEFORE INSERT OR UPDATE OF submission_id, quest_instance_id ON votes
FOR EACH ROW EXECUTE FUNCTION assert_vote_submission_quest();

DROP TRIGGER IF EXISTS game_sessions_event_game_check ON game_sessions;
CREATE TRIGGER game_sessions_event_game_check
BEFORE INSERT OR UPDATE OF game_event_id, game_id ON game_sessions
FOR EACH ROW EXECUTE FUNCTION assert_game_event_game();

DROP TRIGGER IF EXISTS game_scores_event_game_check ON game_scores;
CREATE TRIGGER game_scores_event_game_check
BEFORE INSERT OR UPDATE OF game_event_id, game_id ON game_scores
FOR EACH ROW EXECUTE FUNCTION assert_game_event_game();

DROP TRIGGER IF EXISTS game_scores_best_session_check ON game_scores;
CREATE TRIGGER game_scores_best_session_check
BEFORE INSERT OR UPDATE OF best_session_id, game_event_id, user_id, game_id ON game_scores
FOR EACH ROW EXECUTE FUNCTION assert_best_session_match();

COMMIT;

-- Down Migration
-- Run only when rolling back migration 10. It restores the previous index
-- definitions and removes the new constraints/triggers.

BEGIN;

DROP TRIGGER IF EXISTS game_scores_best_session_check ON game_scores;
DROP TRIGGER IF EXISTS game_scores_event_game_check ON game_scores;
DROP TRIGGER IF EXISTS game_sessions_event_game_check ON game_sessions;
DROP TRIGGER IF EXISTS votes_submission_quest_check ON votes;
DROP TRIGGER IF EXISTS quest_submissions_team_quest_check ON quest_submissions;

DROP FUNCTION IF EXISTS assert_best_session_match();
DROP FUNCTION IF EXISTS assert_game_event_game();
DROP FUNCTION IF EXISTS assert_vote_submission_quest();
DROP FUNCTION IF EXISTS assert_submission_team_quest();

DROP INDEX IF EXISTS appeals_case_idx;
DROP INDEX IF EXISTS portfolio_items_user_quest_idx;
DROP INDEX IF EXISTS badge_awards_user_source_idx;
DROP INDEX IF EXISTS xp_transactions_source_idx;
DROP INDEX IF EXISTS result_adjustments_result_idx;
DROP INDEX IF EXISTS votes_submission_idx;

DROP INDEX IF EXISTS notifications_user_unread_idx;
CREATE INDEX notifications_user_unread_idx
  ON notifications (user_id, created_at DESC) WHERE read_at IS NULL;
DROP INDEX IF EXISTS notifications_user_created_idx;
CREATE INDEX notifications_user_created_idx
  ON notifications (user_id, created_at DESC);
DROP INDEX IF EXISTS audit_logs_created_at_idx;
CREATE INDEX audit_logs_created_at_idx ON audit_logs (created_at DESC);
DROP INDEX IF EXISTS audit_logs_actor_idx;
CREATE INDEX audit_logs_actor_idx ON audit_logs (actor_user_id);
DROP INDEX IF EXISTS job_outbox_status_available_idx;
CREATE INDEX job_outbox_status_available_idx ON job_outbox (status, available_at);
DROP INDEX IF EXISTS zone_posts_zone_created_idx;
CREATE INDEX zone_posts_zone_created_idx
  ON zone_posts (zone_id, pinned DESC, created_at DESC)
  WHERE status = 'published';
DROP INDEX IF EXISTS comments_post_created_idx;
CREATE INDEX comments_post_created_idx
  ON comments (post_id, created_at)
  WHERE status = 'published';

ALTER TABLE votes ADD CONSTRAINT votes_quest_instance_id_submission_id_voter_id_key
  UNIQUE (quest_instance_id, submission_id, voter_id);
CREATE INDEX IF NOT EXISTS moderation_cases_report_idx ON moderation_cases (report_id);
CREATE INDEX IF NOT EXISTS notification_preferences_user_idx ON notification_preferences (user_id);
CREATE INDEX IF NOT EXISTS user_privacy_settings_user_id_idx ON user_privacy_settings (user_id);
CREATE INDEX IF NOT EXISTS zone_rules_zone_idx ON zone_rules (zone_id, position);
CREATE INDEX IF NOT EXISTS game_sessions_event_user_idx
  ON game_sessions (game_event_id, user_id, attempt_number);
CREATE INDEX IF NOT EXISTS idx_votes_quest ON votes (quest_instance_id);
CREATE INDEX IF NOT EXISTS idx_quest_amendments_quest
  ON quest_amendments (quest_instance_id, version DESC);

ALTER TABLE leaderboard_snapshots DROP CONSTRAINT IF EXISTS leaderboard_snapshots_ranking_array;
ALTER TABLE portfolio_items DROP CONSTRAINT IF EXISTS portfolio_items_evidence_object;
ALTER TABLE badge_awards DROP CONSTRAINT IF EXISTS badge_awards_evidence_object;
ALTER TABLE result_adjustments DROP CONSTRAINT IF EXISTS result_adjustments_changes_object;
ALTER TABLE quest_results DROP CONSTRAINT IF EXISTS quest_results_reward_object;
ALTER TABLE quest_results DROP CONSTRAINT IF EXISTS quest_results_ranking_array;
ALTER TABLE vote_eligibility_snapshots DROP CONSTRAINT IF EXISTS vote_eligibility_snapshots_snapshot_object;
ALTER TABLE quest_amendments DROP CONSTRAINT IF EXISTS quest_amendments_changes_object;
ALTER TABLE job_outbox DROP CONSTRAINT IF EXISTS job_outbox_payload_object;
ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_metadata_object;
ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_role_check;

COMMIT;

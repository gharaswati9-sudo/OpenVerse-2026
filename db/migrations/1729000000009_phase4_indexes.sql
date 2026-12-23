-- Migration 9: Phase 4 indexes

BEGIN;

CREATE INDEX IF NOT EXISTS moderation_cases_status_priority_idx
  ON moderation_cases (status, priority, created_at DESC);
CREATE INDEX IF NOT EXISTS moderation_cases_target_idx
  ON moderation_cases (target_type, target_id);
CREATE INDEX IF NOT EXISTS moderation_cases_assigned_idx
  ON moderation_cases (assigned_to, status);
CREATE INDEX IF NOT EXISTS moderation_cases_report_idx
  ON moderation_cases (report_id);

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
CREATE UNIQUE INDEX IF NOT EXISTS appeals_one_open_per_action_idx
  ON appeals (action_id) WHERE status IN ('open', 'reviewing');

CREATE INDEX IF NOT EXISTS platform_categories_kind_sort_idx
  ON platform_categories (kind, sort_order, label);
CREATE INDEX IF NOT EXISTS badge_definitions_key_version_idx
  ON badge_definitions (key, version DESC);
CREATE INDEX IF NOT EXISTS platform_quest_templates_active_idx
  ON platform_quest_templates (active, title);
CREATE INDEX IF NOT EXISTS announcements_active_window_idx
  ON announcements (active, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS rate_limit_events_policy_time_idx
  ON rate_limit_events (policy_key, occurred_at DESC);
CREATE INDEX IF NOT EXISTS rate_limit_events_time_idx
  ON rate_limit_events (occurred_at DESC);

CREATE INDEX IF NOT EXISTS users_suspended_idx
  ON users (suspended_until) WHERE suspended_until IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_deleted_idx
  ON users (deleted_at) WHERE deleted_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS audit_logs_entity_idx
  ON audit_logs (entity_type, entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS zone_posts_zone_created_idx
  ON zone_posts (zone_id, pinned DESC, created_at DESC)
  WHERE status = 'published';
CREATE INDEX IF NOT EXISTS zone_posts_author_idx
  ON zone_posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS comments_post_created_idx
  ON comments (post_id, created_at)
  WHERE status = 'published';
CREATE INDEX IF NOT EXISTS comments_author_idx
  ON comments (author_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
  ON notifications (user_id, created_at DESC) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS notification_preferences_user_idx
  ON notification_preferences (user_id);
CREATE INDEX IF NOT EXISTS email_deliveries_outbox_idx
  ON email_deliveries (outbox_id);
CREATE INDEX IF NOT EXISTS email_deliveries_user_idx
  ON email_deliveries (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS games_active_sort_idx
  ON games (active, sort_order, name);
CREATE INDEX IF NOT EXISTS game_events_zone_start_idx
  ON game_events (zone_id, starts_at, id);
CREATE INDEX IF NOT EXISTS game_events_start_idx
  ON game_events (starts_at, id) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS game_events_game_idx
  ON game_events (game_id, starts_at DESC);
CREATE INDEX IF NOT EXISTS game_events_created_by_idx
  ON game_events (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS game_sessions_event_user_idx
  ON game_sessions (game_event_id, user_id, attempt_number);
CREATE INDEX IF NOT EXISTS game_sessions_status_idx
  ON game_sessions (status, expires_at);
CREATE INDEX IF NOT EXISTS game_sessions_user_idx
  ON game_sessions (user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS game_scores_event_best_idx
  ON game_scores (game_event_id, best_score DESC, first_submitted_at ASC);
CREATE INDEX IF NOT EXISTS game_scores_user_idx
  ON game_scores (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS game_score_adjustments_score_idx
  ON game_score_adjustments (game_score_id, created_at DESC);

CREATE INDEX IF NOT EXISTS data_requests_user_created_idx
  ON data_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS data_requests_scheduled_idx
  ON data_requests (status, scheduled_for) WHERE status IN ('scheduled', 'processing');
CREATE UNIQUE INDEX IF NOT EXISTS data_requests_one_open_deletion_idx
  ON data_requests (user_id)
  WHERE request_type = 'deletion' AND status IN ('pending_confirmation', 'scheduled', 'processing');

COMMIT;

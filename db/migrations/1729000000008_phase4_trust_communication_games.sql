-- Migration 8: Phase 4 trust, communication, quest games and rights

BEGIN;

-- ---------------------------------------------------------------------------
-- Account enforcement and legal fields
-- ---------------------------------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_until timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS discovery_restricted_until timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;

-- ---------------------------------------------------------------------------
-- Moderation cases, actions, appeals and admin configuration
-- ---------------------------------------------------------------------------
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
ALTER TABLE reports ADD CONSTRAINT reports_target_type_check
  CHECK (target_type IN ('user', 'zone', 'activity', 'problem', 'post', 'comment', 'quest', 'submission', 'game_event'));

CREATE TABLE IF NOT EXISTS moderation_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid UNIQUE REFERENCES reports(id) ON DELETE SET NULL,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'open',
  priority text NOT NULL DEFAULT 'normal',
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  CONSTRAINT moderation_cases_target_type_check CHECK (
    target_type IN ('user', 'zone', 'activity', 'problem', 'post', 'comment', 'quest', 'submission', 'game_event')
  ),
  CONSTRAINT moderation_cases_status_check CHECK (status IN ('open', 'in_review', 'resolved', 'dismissed')),
  CONSTRAINT moderation_cases_priority_check CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  CONSTRAINT moderation_cases_resolution_len CHECK (resolution_note IS NULL OR char_length(resolution_note) BETWEEN 3 AND 2000)
);

CREATE TABLE IF NOT EXISTS moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid REFERENCES moderation_cases(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action_type text NOT NULL,
  target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_type text,
  target_id uuid,
  zone_id uuid REFERENCES zones(id) ON DELETE SET NULL,
  reason text NOT NULL,
  expires_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT moderation_actions_type_check CHECK (
    action_type IN (
      'hide_content', 'remove_content', 'warn', 'remove_member', 'restrict_zone',
      'suspend_account', 'restrict_discovery', 'escalate', 'dismiss', 'note'
    )
  ),
  CONSTRAINT moderation_actions_reason_len CHECK (char_length(reason) BETWEEN 3 AND 1000),
  CONSTRAINT moderation_actions_metadata_object CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE TABLE IF NOT EXISTS appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_id uuid NOT NULL REFERENCES moderation_actions(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  case_id uuid REFERENCES moderation_cases(id) ON DELETE SET NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  reviewer_id uuid REFERENCES users(id) ON DELETE SET NULL,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT appeals_reason_len CHECK (char_length(reason) BETWEEN 10 AND 2000),
  CONSTRAINT appeals_status_check CHECK (status IN ('open', 'reviewing', 'upheld', 'overturned', 'dismissed')),
  CONSTRAINT appeals_resolution_len CHECK (resolution_note IS NULL OR char_length(resolution_note) BETWEEN 3 AND 2000)
);

CREATE TABLE IF NOT EXISTS platform_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  value text NOT NULL,
  label text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_categories_kind_check CHECK (kind IN ('zone', 'problem', 'quest', 'game')),
  CONSTRAINT platform_categories_value_len CHECK (char_length(value) BETWEEN 2 AND 40),
  CONSTRAINT platform_categories_label_len CHECK (char_length(label) BETWEEN 2 AND 80),
  CONSTRAINT platform_categories_unique UNIQUE (kind, value)
);

CREATE TABLE IF NOT EXISTS badge_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  name text NOT NULL,
  description text NOT NULL,
  criteria jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_required boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT badge_definitions_key_format CHECK (key ~ '^[a-z0-9_]{2,60}$'),
  CONSTRAINT badge_definitions_version_check CHECK (version >= 1),
  CONSTRAINT badge_definitions_name_len CHECK (char_length(name) BETWEEN 2 AND 80),
  CONSTRAINT badge_definitions_desc_len CHECK (char_length(description) BETWEEN 3 AND 500),
  CONSTRAINT badge_definitions_criteria_object CHECK (jsonb_typeof(criteria) = 'object'),
  CONSTRAINT badge_definitions_key_version_unique UNIQUE (key, version)
);

CREATE TABLE IF NOT EXISTS platform_quest_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL,
  defaults jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_quest_templates_key_format CHECK (key ~ '^[a-z0-9-]{2,60}$'),
  CONSTRAINT platform_quest_templates_title_len CHECK (char_length(title) BETWEEN 3 AND 120),
  CONSTRAINT platform_quest_templates_desc_len CHECK (char_length(description) BETWEEN 10 AND 2000),
  CONSTRAINT platform_quest_templates_defaults_object CHECK (jsonb_typeof(defaults) = 'object')
);

CREATE TABLE IF NOT EXISTS feature_flags (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  description text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feature_flags_key_format CHECK (key ~ '^[a-z0-9_]{2,60}$')
);

CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body text NOT NULL,
  tone text NOT NULL DEFAULT 'info',
  active boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT announcements_body_len CHECK (char_length(body) BETWEEN 3 AND 500),
  CONSTRAINT announcements_tone_check CHECK (tone IN ('info', 'warning', 'success')),
  CONSTRAINT announcements_window_check CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS rate_limit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_key text NOT NULL,
  subject_hash text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rate_limit_events_policy_len CHECK (char_length(policy_key) BETWEEN 2 AND 80),
  CONSTRAINT rate_limit_events_subject_len CHECK (char_length(subject_hash) BETWEEN 8 AND 128)
);

-- ---------------------------------------------------------------------------
-- Communication: Zone posts, comments, notifications and transactional email
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS zone_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  kind text NOT NULL DEFAULT 'discussion',
  status text NOT NULL DEFAULT 'published',
  pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zone_posts_title_len CHECK (char_length(title) BETWEEN 2 AND 120),
  CONSTRAINT zone_posts_body_len CHECK (char_length(body) BETWEEN 1 AND 5000),
  CONSTRAINT zone_posts_kind_check CHECK (kind IN ('announcement', 'discussion', 'update')),
  CONSTRAINT zone_posts_status_check CHECK (status IN ('published', 'hidden', 'removed'))
);

CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES zone_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'published',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT comments_body_len CHECK (char_length(body) BETWEEN 1 AND 2000),
  CONSTRAINT comments_status_check CHECK (status IN ('published', 'hidden', 'removed'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  link_path text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_type_check CHECK (
    type IN (
      'invite', 'rsvp', 'quest_deadline', 'team', 'review', 'result',
      'game_event', 'moderation', 'system', 'post', 'comment', 'appeal'
    )
  ),
  CONSTRAINT notifications_title_len CHECK (char_length(title) BETWEEN 2 AND 160),
  CONSTRAINT notifications_body_len CHECK (char_length(body) BETWEEN 2 AND 2000),
  CONSTRAINT notifications_data_object CHECK (jsonb_typeof(data) = 'object'),
  CONSTRAINT notifications_link_len CHECK (link_path IS NULL OR (char_length(link_path) BETWEEN 1 AND 500 AND link_path LIKE '/%'))
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  in_app boolean NOT NULL DEFAULT true,
  email boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_id uuid REFERENCES job_outbox(id) ON DELETE SET NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  to_email text NOT NULL,
  template text NOT NULL,
  status text NOT NULL,
  provider_id text,
  error text,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_deliveries_status_check CHECK (status IN ('sent', 'failed', 'skipped')),
  CONSTRAINT email_deliveries_template_len CHECK (char_length(template) BETWEEN 2 AND 80)
);

-- ---------------------------------------------------------------------------
-- Quest games: catalog, community events, sessions and verified scores
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL,
  rules text NOT NULL,
  game_type text NOT NULL,
  difficulty text NOT NULL DEFAULT 'normal',
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  version integer NOT NULL DEFAULT 1,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT games_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 3 AND 60),
  CONSTRAINT games_name_len CHECK (char_length(name) BETWEEN 2 AND 80),
  CONSTRAINT games_description_len CHECK (char_length(description) BETWEEN 10 AND 1000),
  CONSTRAINT games_rules_len CHECK (char_length(rules) BETWEEN 10 AND 5000),
  CONSTRAINT games_type_check CHECK (game_type IN ('2048', 'tic_tac_toe', 'sliding_puzzle', 'memory_match')),
  CONSTRAINT games_difficulty_check CHECK (difficulty IN ('easy', 'normal', 'hard')),
  CONSTRAINT games_config_object CHECK (jsonb_typeof(config) = 'object'),
  CONSTRAINT games_version_check CHECK (version >= 1),
  CONSTRAINT games_sort_order_check CHECK (sort_order >= 0)
);

CREATE TABLE IF NOT EXISTS game_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid REFERENCES zones(id) ON DELETE CASCADE,
  game_id uuid NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL,
  eligibility text,
  timezone text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  submission_opens_at timestamptz NOT NULL,
  submission_closes_at timestamptz NOT NULL,
  attempt_limit integer NOT NULL DEFAULT 3,
  tie_break text NOT NULL DEFAULT 'best_score_earliest',
  recognition text NOT NULL,
  cancellation_policy text NOT NULL,
  status text NOT NULL DEFAULT 'published',
  cancelled_at timestamptz,
  cancelled_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_events_title_len CHECK (char_length(title) BETWEEN 3 AND 120),
  CONSTRAINT game_events_description_len CHECK (char_length(description) BETWEEN 10 AND 3000),
  CONSTRAINT game_events_eligibility_len CHECK (eligibility IS NULL OR char_length(eligibility) <= 300),
  CONSTRAINT game_events_timezone_len CHECK (char_length(timezone) BETWEEN 3 AND 64),
  CONSTRAINT game_events_window_order CHECK (starts_at < ends_at),
  CONSTRAINT game_events_submission_window_order CHECK (
    submission_opens_at >= starts_at AND submission_closes_at >= submission_opens_at
  ),
  CONSTRAINT game_events_attempt_limit_check CHECK (attempt_limit BETWEEN 1 AND 20),
  CONSTRAINT game_events_tie_break_check CHECK (tie_break = 'best_score_earliest'),
  CONSTRAINT game_events_recognition_len CHECK (char_length(recognition) BETWEEN 3 AND 500),
  CONSTRAINT game_events_cancellation_policy_len CHECK (char_length(cancellation_policy) BETWEEN 5 AND 500),
  CONSTRAINT game_events_status_check CHECK (status IN ('draft', 'published', 'cancelled')),
  CONSTRAINT game_events_cancel_shape CHECK (
    status <> 'cancelled' OR (cancelled_at IS NOT NULL AND cancelled_reason IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_event_id uuid NOT NULL REFERENCES game_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id uuid NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
  attempt_number integer NOT NULL,
  seed text NOT NULL,
  attempt_token_hash text NOT NULL UNIQUE,
  move_log jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'in_progress',
  score integer,
  duration_ms integer,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  submitted_at timestamptz,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_sessions_attempt_check CHECK (attempt_number BETWEEN 1 AND 100),
  CONSTRAINT game_sessions_token_len CHECK (char_length(attempt_token_hash) = 64),
  CONSTRAINT game_sessions_seed_len CHECK (char_length(seed) BETWEEN 1 AND 128),
  CONSTRAINT game_sessions_move_log_array CHECK (jsonb_typeof(move_log) = 'array'),
  CONSTRAINT game_sessions_status_check CHECK (
    status IN ('in_progress', 'submitted', 'abandoned', 'expired', 'flagged')
  ),
  CONSTRAINT game_sessions_score_check CHECK (score IS NULL OR score BETWEEN 0 AND 1000000),
  CONSTRAINT game_sessions_duration_check CHECK (duration_ms IS NULL OR duration_ms BETWEEN 0 AND 86400000),
  CONSTRAINT game_sessions_unique_attempt UNIQUE (game_event_id, user_id, attempt_number)
);

CREATE TABLE IF NOT EXISTS game_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_event_id uuid NOT NULL REFERENCES game_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id uuid NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
  best_score integer NOT NULL,
  best_session_id uuid REFERENCES game_sessions(id) ON DELETE SET NULL,
  attempts_used integer NOT NULL DEFAULT 0,
  first_submitted_at timestamptz,
  last_submitted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_scores_score_check CHECK (best_score BETWEEN 0 AND 1000000),
  CONSTRAINT game_scores_attempts_check CHECK (attempts_used BETWEEN 0 AND 100),
  CONSTRAINT game_scores_event_user_unique UNIQUE (game_event_id, user_id)
);

CREATE TABLE IF NOT EXISTS game_score_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_score_id uuid NOT NULL REFERENCES game_scores(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  previous_score integer NOT NULL,
  new_score integer NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_score_adjustments_previous_check CHECK (previous_score BETWEEN 0 AND 1000000),
  CONSTRAINT game_score_adjustments_new_check CHECK (new_score BETWEEN 0 AND 1000000),
  CONSTRAINT game_score_adjustments_reason_len CHECK (char_length(reason) BETWEEN 3 AND 1000)
);

-- ---------------------------------------------------------------------------
-- Rights: export and deletion request workflow
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS data_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending_confirmation',
  confirmation_token_hash text UNIQUE,
  confirmed_at timestamptz,
  scheduled_for timestamptz,
  processing_started_at timestamptz,
  completed_at timestamptz,
  result jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT data_requests_type_check CHECK (request_type IN ('export', 'deletion')),
  CONSTRAINT data_requests_status_check CHECK (
    status IN ('pending_confirmation', 'scheduled', 'processing', 'completed', 'failed', 'cancelled')
  ),
  CONSTRAINT data_requests_result_object CHECK (result IS NULL OR jsonb_typeof(result) = 'object'),
  CONSTRAINT data_requests_error_len CHECK (error IS NULL OR char_length(error) <= 1000)
);

-- ---------------------------------------------------------------------------
-- Updated-at triggers
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS moderation_cases_set_updated_at ON moderation_cases;
CREATE TRIGGER moderation_cases_set_updated_at BEFORE UPDATE ON moderation_cases
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS appeals_set_updated_at ON appeals;
CREATE TRIGGER appeals_set_updated_at BEFORE UPDATE ON appeals
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS platform_categories_set_updated_at ON platform_categories;
CREATE TRIGGER platform_categories_set_updated_at BEFORE UPDATE ON platform_categories
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS platform_quest_templates_set_updated_at ON platform_quest_templates;
CREATE TRIGGER platform_quest_templates_set_updated_at BEFORE UPDATE ON platform_quest_templates
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS feature_flags_set_updated_at ON feature_flags;
CREATE TRIGGER feature_flags_set_updated_at BEFORE UPDATE ON feature_flags
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS announcements_set_updated_at ON announcements;
CREATE TRIGGER announcements_set_updated_at BEFORE UPDATE ON announcements
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_posts_set_updated_at ON zone_posts;
CREATE TRIGGER zone_posts_set_updated_at BEFORE UPDATE ON zone_posts
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS comments_set_updated_at ON comments;
CREATE TRIGGER comments_set_updated_at BEFORE UPDATE ON comments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS notification_preferences_set_updated_at ON notification_preferences;
CREATE TRIGGER notification_preferences_set_updated_at BEFORE UPDATE ON notification_preferences
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS games_set_updated_at ON games;
CREATE TRIGGER games_set_updated_at BEFORE UPDATE ON games
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS game_events_set_updated_at ON game_events;
CREATE TRIGGER game_events_set_updated_at BEFORE UPDATE ON game_events
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS game_sessions_set_updated_at ON game_sessions;
CREATE TRIGGER game_sessions_set_updated_at BEFORE UPDATE ON game_sessions
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS game_scores_set_updated_at ON game_scores;
CREATE TRIGGER game_scores_set_updated_at BEFORE UPDATE ON game_scores
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS data_requests_set_updated_at ON data_requests;
CREATE TRIGGER data_requests_set_updated_at BEFORE UPDATE ON data_requests
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Append-only audit and moderation action history.
CREATE OR REPLACE FUNCTION forbid_history_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit and moderation history is append-only';
END;
$$;

DROP TRIGGER IF EXISTS audit_logs_append_only ON audit_logs;
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION forbid_history_mutation();

DROP TRIGGER IF EXISTS moderation_actions_append_only ON moderation_actions;
CREATE TRIGGER moderation_actions_append_only BEFORE UPDATE OR DELETE ON moderation_actions
FOR EACH ROW EXECUTE FUNCTION forbid_history_mutation();

COMMIT;

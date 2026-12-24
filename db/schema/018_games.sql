-- Zonbify schema: Quest games catalog, events, sessions, scores and adjustments.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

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

COMMIT;

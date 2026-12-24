-- Zonbify schema: XP, badges, portfolio items and leaderboard snapshots.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE TABLE IF NOT EXISTS xp_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type text NOT NULL,
  source_id uuid,
  reason text NOT NULL,
  amount integer NOT NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT xp_transactions_amount_check CHECK (amount BETWEEN 1 AND 10000),
  CONSTRAINT xp_transactions_source_check CHECK (source_type IN ('quest_completion','reviewed_contribution','collaboration','learning','verified_event'))
);

CREATE TABLE IF NOT EXISTS badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  criteria jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_required boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS badge_awards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  badge_id uuid NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type text NOT NULL,
  source_id uuid,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key text NOT NULL UNIQUE,
  awarded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT badge_awards_evidence_object CHECK (jsonb_typeof(evidence) = 'object')
);

CREATE TABLE IF NOT EXISTS portfolio_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_instance_id uuid REFERENCES quest_instances(id) ON DELETE SET NULL,
  submission_id uuid REFERENCES quest_submissions(id) ON DELETE SET NULL,
  title text NOT NULL,
  individual_contribution text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_items_evidence_object CHECK (jsonb_typeof(evidence) = 'object')
);

CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type text NOT NULL,
  scope_id uuid,
  season_key text,
  ranking jsonb NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT leaderboard_scope_check CHECK (scope_type IN ('personal','zone','team','seasonal')),
  CONSTRAINT leaderboard_snapshots_ranking_array CHECK (jsonb_typeof(ranking) = 'array')
);

COMMIT;

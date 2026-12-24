-- Zonbify schema: Voting, quest results and result adjustments.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE TABLE IF NOT EXISTS vote_eligibility_snapshots (
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  voter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  eligible boolean NOT NULL,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quest_instance_id, voter_id),
  CONSTRAINT vote_eligibility_snapshots_snapshot_object CHECK (jsonb_typeof(snapshot) = 'object')
);

CREATE TABLE IF NOT EXISTS votes (
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  voter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submission_id uuid NOT NULL REFERENCES quest_submissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quest_instance_id, voter_id)
);

CREATE TABLE IF NOT EXISTS quest_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_instance_id uuid NOT NULL UNIQUE REFERENCES quest_instances(id) ON DELETE CASCADE,
  ranking jsonb NOT NULL,
  outcome text NOT NULL,
  explanation text NOT NULL,
  judge_notes text,
  reward_allocation jsonb NOT NULL DEFAULT '{}'::jsonb,
  finalized_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT quest_results_ranking_array CHECK (jsonb_typeof(ranking) = 'array'),
  CONSTRAINT quest_results_reward_object CHECK (jsonb_typeof(reward_allocation) = 'object')
);

CREATE TABLE IF NOT EXISTS result_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_result_id uuid NOT NULL REFERENCES quest_results(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text NOT NULL,
  changes jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT result_adjustments_changes_object CHECK (jsonb_typeof(changes) = 'object')
);

COMMIT;

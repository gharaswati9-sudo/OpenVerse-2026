-- Migration 4: Phase 3 quest loop schema

BEGIN;

CREATE TABLE IF NOT EXISTS problems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  context text NOT NULL,
  category text NOT NULL,
  desired_outcome text NOT NULL,
  safety_considerations text,
  area_label text,
  status text NOT NULL DEFAULT 'submitted',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT problems_title_len CHECK (char_length(title) BETWEEN 3 AND 120),
  CONSTRAINT problems_context_len CHECK (char_length(context) BETWEEN 20 AND 5000),
  CONSTRAINT problems_category_len CHECK (char_length(category) BETWEEN 2 AND 40),
  CONSTRAINT problems_outcome_len CHECK (char_length(desired_outcome) BETWEEN 10 AND 1000),
  CONSTRAINT problems_safety_len CHECK (safety_considerations IS NULL OR char_length(safety_considerations) <= 1000),
  CONSTRAINT problems_status_check CHECK (status IN ('submitted','under_review','accepted','converted','duplicate','deferred','declined'))
);

CREATE TABLE IF NOT EXISTS problem_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id uuid NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT problem_comments_body_len CHECK (char_length(body) BETWEEN 1 AND 2000)
);

CREATE TABLE IF NOT EXISTS problem_supports (
  problem_id uuid NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (problem_id, user_id)
);

CREATE TABLE IF NOT EXISTS problem_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id uuid NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  from_status text,
  to_status text NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quest_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  title text NOT NULL,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quest_instances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  template_id uuid REFERENCES quest_templates(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  goal text NOT NULL,
  brief text NOT NULL,
  category text NOT NULL,
  difficulty text NOT NULL DEFAULT 'open',
  rules text NOT NULL,
  eligibility text,
  format text NOT NULL DEFAULT 'either',
  mode text NOT NULL DEFAULT 'hybrid',
  quest_type text NOT NULL DEFAULT 'Impact',
  capacity integer,
  required_skills text[] NOT NULL DEFAULT '{}',
  deliverables text NOT NULL,
  evidence_criteria text NOT NULL,
  safety_guidance text NOT NULL,
  rewards text NOT NULL,
  submission_deadline timestamptz NOT NULL,
  voting_deadline timestamptz NOT NULL,
  review_deadline timestamptz,
  start_at timestamptz,
  end_at timestamptz,
  status text NOT NULL DEFAULT 'draft',
  tie_break text NOT NULL DEFAULT 'earliest_submission',
  vote_mode text NOT NULL DEFAULT 'community',
  published_at timestamptz,
  finalized_at timestamptz,
  cancelled_at timestamptz,
  cancelled_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT quest_instances_title_len CHECK (char_length(title) BETWEEN 3 AND 120),
  CONSTRAINT quest_instances_goal_len CHECK (char_length(goal) BETWEEN 10 AND 1000),
  CONSTRAINT quest_instances_brief_len CHECK (char_length(brief) BETWEEN 20 AND 5000),
  CONSTRAINT quest_instances_format_check CHECK (format IN ('individual','team','either')),
  CONSTRAINT quest_instances_mode_check CHECK (mode IN ('online','offline','hybrid')),
  CONSTRAINT quest_instances_type_check CHECK (quest_type IN ('Invent','Explore','Impact','Experiment','Mystery')),
  CONSTRAINT quest_instances_status_check CHECK (status IN ('draft','scheduled','published','open','in_progress','submissions_closed','review','voting','finalized','archived','cancelled')),
  CONSTRAINT quest_instances_vote_mode_check CHECK (vote_mode IN ('none','community','hybrid')),
  CONSTRAINT quest_instances_tie_break_check CHECK (tie_break IN ('judge_then_submission','earliest_submission')),
  CONSTRAINT quest_instances_capacity_check CHECK (capacity IS NULL OR (capacity >= 1 AND capacity <= 5000)),
  CONSTRAINT quest_instances_deadlines_check CHECK (submission_deadline < voting_deadline),
  CONSTRAINT quest_instances_cancel_reason CHECK (cancelled_at IS NULL OR (cancelled_reason IS NOT NULL AND char_length(cancelled_reason) >= 3))
);

CREATE TABLE IF NOT EXISTS problem_quest_links (
  problem_id uuid NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  linked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (problem_id, quest_instance_id)
);

CREATE TABLE IF NOT EXISTS quest_participants (
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'joined',
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  PRIMARY KEY (quest_instance_id, user_id),
  CONSTRAINT quest_participants_status_check CHECK (status IN ('joined','left'))
);

CREATE TABLE IF NOT EXISTS quest_dependencies (
  quest_instance_id uuid PRIMARY KEY REFERENCES quest_instances(id) ON DELETE CASCADE,
  prerequisite_quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS quest_amendments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  version integer NOT NULL,
  changes jsonb NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quest_instance_id, version)
);

CREATE TABLE IF NOT EXISTS quest_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  notice_type text NOT NULL,
  message text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  name text NOT NULL,
  purpose text,
  leader_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skills_sought text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'forming',
  capacity integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teams_name_len CHECK (char_length(name) BETWEEN 2 AND 80),
  CONSTRAINT teams_status_check CHECK (status IN ('forming','active','archived')),
  CONSTRAINT teams_capacity_check CHECK (capacity IS NULL OR (capacity >= 1 AND capacity <= 100))
);

CREATE TABLE IF NOT EXISTS team_members (
  team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  PRIMARY KEY (team_id, user_id)
);

CREATE TABLE IF NOT EXISTS team_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  invitee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, invitee_id),
  CONSTRAINT team_invitations_status_check CHECK (status IN ('pending','accepted','declined','cancelled'))
);

CREATE TABLE IF NOT EXISTS team_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  title text NOT NULL,
  assignee_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'todo',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT team_tasks_status_check CHECK (status IN ('todo','doing','done'))
);

CREATE TABLE IF NOT EXISTS quest_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_id uuid REFERENCES teams(id) ON DELETE SET NULL,
  title text NOT NULL,
  text_content text,
  project_url text,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  contribution text,
  status text NOT NULL DEFAULT 'draft',
  version integer NOT NULL DEFAULT 1,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quest_instance_id, author_id, version),
  CONSTRAINT quest_submissions_status_check CHECK (status IN ('draft','submitted','needs_changes','approved','rejected','withdrawn','hidden')),
  CONSTRAINT quest_submissions_text_len CHECK (text_content IS NULL OR char_length(text_content) <= 10000),
  CONSTRAINT quest_submissions_project_url CHECK (project_url IS NULL OR project_url ~ '^https://'),
  CONSTRAINT quest_submissions_evidence_object CHECK (jsonb_typeof(evidence) = 'array')
);

CREATE TABLE IF NOT EXISTS submission_assets (
  submission_id uuid NOT NULL REFERENCES quest_submissions(id) ON DELETE CASCADE,
  uploaded_asset_id uuid NOT NULL REFERENCES uploaded_assets(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (submission_id, uploaded_asset_id)
);

CREATE TABLE IF NOT EXISTS submission_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES quest_submissions(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT submission_reviews_status_check CHECK (to_status IN ('submitted','needs_changes','approved','rejected','hidden'))
);

CREATE TABLE IF NOT EXISTS vote_eligibility_snapshots (
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  voter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  eligible boolean NOT NULL,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quest_instance_id, voter_id)
);

CREATE TABLE IF NOT EXISTS votes (
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  voter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submission_id uuid NOT NULL REFERENCES quest_submissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (quest_instance_id, voter_id),
  UNIQUE (quest_instance_id, submission_id, voter_id)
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
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS result_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_result_id uuid NOT NULL REFERENCES quest_results(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text NOT NULL,
  changes jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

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
  awarded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS portfolio_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_instance_id uuid REFERENCES quest_instances(id) ON DELETE SET NULL,
  submission_id uuid REFERENCES quest_submissions(id) ON DELETE SET NULL,
  title text NOT NULL,
  individual_contribution text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type text NOT NULL,
  scope_id uuid,
  season_key text,
  ranking jsonb NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT leaderboard_scope_check CHECK (scope_type IN ('personal','zone','team','seasonal'))
);

COMMIT;

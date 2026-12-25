-- Zonbify schema: Quest templates, instances, participants, amendments and notices.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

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

CREATE TABLE IF NOT EXISTS quest_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'published',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT quest_comments_body_len CHECK (char_length(body) BETWEEN 1 AND 2000),
  CONSTRAINT quest_comments_status_check CHECK (status IN ('published', 'hidden', 'removed'))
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
  UNIQUE (quest_instance_id, version),
  CONSTRAINT quest_amendments_changes_object CHECK (jsonb_typeof(changes) = 'object')
);

CREATE TABLE IF NOT EXISTS quest_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_instance_id uuid NOT NULL REFERENCES quest_instances(id) ON DELETE CASCADE,
  notice_type text NOT NULL,
  message text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;

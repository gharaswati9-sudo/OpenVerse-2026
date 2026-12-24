-- Zonbify schema: Quest teams, membership, invitations and tasks.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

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
  PRIMARY KEY (team_id, user_id),
  CONSTRAINT team_members_role_check CHECK (role IN ('leader', 'member'))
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

COMMIT;

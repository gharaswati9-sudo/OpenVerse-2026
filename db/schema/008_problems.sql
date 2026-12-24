-- Zonbify schema: Community problems, comments and status history.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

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

CREATE TABLE IF NOT EXISTS problem_assets (
  problem_id uuid NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  uploaded_asset_id uuid NOT NULL REFERENCES uploaded_assets(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (problem_id, uploaded_asset_id),
  CONSTRAINT problem_assets_position_non_negative CHECK (position >= 0)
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

COMMIT;

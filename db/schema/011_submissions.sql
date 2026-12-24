-- Zonbify schema: Quest submissions, evidence links and reviews.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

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

COMMIT;

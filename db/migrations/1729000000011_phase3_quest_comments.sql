-- Migration 11: quest discussion comments

BEGIN;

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

CREATE INDEX IF NOT EXISTS idx_quest_comments_quest
  ON quest_comments(quest_instance_id, created_at);

COMMIT;

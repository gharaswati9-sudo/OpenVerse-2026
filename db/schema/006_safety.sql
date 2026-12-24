-- Zonbify schema: Safety intake: reports, blocks and mutes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  target_label text,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  CONSTRAINT reports_target_type_check CHECK (target_type IN ('user', 'zone', 'activity', 'problem', 'post', 'comment', 'quest', 'submission', 'game_event')),
  CONSTRAINT reports_reason_check CHECK (reason IN ('harassment', 'spam', 'hate', 'safety', 'impersonation', 'other')),
  CONSTRAINT reports_status_check CHECK (status IN ('open', 'reviewed', 'dismissed')),
  CONSTRAINT reports_details_len CHECK (details IS NULL OR char_length(details) <= 1000),
  CONSTRAINT reports_target_label_len CHECK (target_label IS NULL OR char_length(target_label) <= 120)
);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT blocks_not_self CHECK (blocker_id <> blocked_id)
);

CREATE TABLE IF NOT EXISTS mutes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type text NOT NULL,
  zone_id uuid REFERENCES zones(id) ON DELETE CASCADE,
  category text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mutes_target_type_check CHECK (target_type IN ('zone', 'category')),
  CONSTRAINT mutes_target_shape CHECK (
    (target_type = 'zone' AND zone_id IS NOT NULL AND category IS NULL) OR
    (target_type = 'category' AND zone_id IS NULL AND category IS NOT NULL AND char_length(category) BETWEEN 2 AND 40)
  )
);

COMMIT;

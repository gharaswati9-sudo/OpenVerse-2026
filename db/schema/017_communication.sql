-- Zonbify schema: Zone posts, comments, notifications and email delivery records.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE TABLE IF NOT EXISTS zone_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  kind text NOT NULL DEFAULT 'discussion',
  status text NOT NULL DEFAULT 'published',
  pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zone_posts_title_len CHECK (char_length(title) BETWEEN 2 AND 120),
  CONSTRAINT zone_posts_body_len CHECK (char_length(body) BETWEEN 1 AND 5000),
  CONSTRAINT zone_posts_kind_check CHECK (kind IN ('announcement', 'discussion', 'update')),
  CONSTRAINT zone_posts_status_check CHECK (status IN ('published', 'hidden', 'removed'))
);

CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES zone_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'published',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT comments_body_len CHECK (char_length(body) BETWEEN 1 AND 2000),
  CONSTRAINT comments_status_check CHECK (status IN ('published', 'hidden', 'removed'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  link_path text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_type_check CHECK (
    type IN (
      'invite', 'rsvp', 'quest_deadline', 'team', 'review', 'result',
      'game_event', 'moderation', 'system', 'post', 'comment', 'appeal'
    )
  ),
  CONSTRAINT notifications_title_len CHECK (char_length(title) BETWEEN 2 AND 160),
  CONSTRAINT notifications_body_len CHECK (char_length(body) BETWEEN 2 AND 2000),
  CONSTRAINT notifications_data_object CHECK (jsonb_typeof(data) = 'object'),
  CONSTRAINT notifications_link_len CHECK (link_path IS NULL OR (char_length(link_path) BETWEEN 1 AND 500 AND link_path LIKE '/%'))
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  in_app boolean NOT NULL DEFAULT true,
  email boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_id uuid REFERENCES job_outbox(id) ON DELETE SET NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  to_email text NOT NULL,
  template text NOT NULL,
  status text NOT NULL,
  provider_id text,
  error text,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_deliveries_status_check CHECK (status IN ('sent', 'failed', 'skipped')),
  CONSTRAINT email_deliveries_template_len CHECK (char_length(template) BETWEEN 2 AND 80)
);

COMMIT;

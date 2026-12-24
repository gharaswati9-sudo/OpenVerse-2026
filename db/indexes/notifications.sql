-- Zonbify indexes: Posts, comments, notifications and email delivery indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS zone_posts_zone_created_idx
  ON zone_posts (zone_id, pinned DESC, created_at DESC, id DESC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS zone_posts_author_idx
  ON zone_posts (author_id, created_at DESC);

CREATE INDEX IF NOT EXISTS comments_post_created_idx
  ON comments (post_id, created_at ASC, id ASC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS comments_author_idx
  ON comments (author_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON notifications (user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
  ON notifications (user_id, created_at DESC, id DESC) WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS email_deliveries_outbox_idx
  ON email_deliveries (outbox_id);

CREATE INDEX IF NOT EXISTS email_deliveries_user_idx
  ON email_deliveries (user_id, created_at DESC);

COMMIT;

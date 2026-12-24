-- Zonbify indexes: Reports, blocks and mutes indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS reports_one_open_per_target_idx
  ON reports (reporter_id, target_type, target_id) WHERE status = 'open';

CREATE INDEX IF NOT EXISTS reports_status_created_idx ON reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS reports_target_idx ON reports (target_type, target_id);

CREATE INDEX IF NOT EXISTS reports_reporter_idx ON reports (reporter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS blocks_blocked_idx ON blocks (blocked_id);

CREATE INDEX IF NOT EXISTS mutes_user_idx ON mutes (user_id, target_type);

CREATE UNIQUE INDEX IF NOT EXISTS mutes_zone_unique_idx
  ON mutes (user_id, zone_id) WHERE target_type = 'zone';

CREATE UNIQUE INDEX IF NOT EXISTS mutes_category_unique_idx
  ON mutes (user_id, category) WHERE target_type = 'category';

CREATE INDEX IF NOT EXISTS mutes_zone_idx ON mutes (zone_id) WHERE zone_id IS NOT NULL;

COMMIT;

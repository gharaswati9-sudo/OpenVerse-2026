-- Zonbify indexes: Activities, locations, RSVPs and attendance indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS activity_locations_coarse_idx
  ON activity_locations (lat_coarse, lng_coarse) WHERE lat_coarse IS NOT NULL;

CREATE INDEX IF NOT EXISTS activity_locations_geohash_idx
  ON activity_locations (geohash) WHERE geohash IS NOT NULL;

CREATE INDEX IF NOT EXISTS activities_zone_start_idx ON activities (zone_id, start_at, id);

CREATE INDEX IF NOT EXISTS activities_start_idx
  ON activities (start_at, id) WHERE status = 'published';

CREATE INDEX IF NOT EXISTS activities_created_by_idx ON activities (created_by, start_at DESC);

CREATE INDEX IF NOT EXISTS activities_zone_active_idx
  ON activities (zone_id, end_at) WHERE status = 'published';

CREATE INDEX IF NOT EXISTS activities_category_idx
  ON activities (category, start_at) WHERE status = 'published';

CREATE INDEX IF NOT EXISTS activity_rsvps_user_idx ON activity_rsvps (user_id, status);

CREATE INDEX IF NOT EXISTS activity_rsvps_activity_status_idx ON activity_rsvps (activity_id, status);

CREATE INDEX IF NOT EXISTS activity_attendance_user_idx ON activity_attendance (user_id);

COMMIT;

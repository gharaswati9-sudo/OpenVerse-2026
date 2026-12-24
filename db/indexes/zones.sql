-- Zonbify indexes: Zone, membership, discovery and upload indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS zones_public_active_idx
  ON zones (created_at DESC, id DESC)
  WHERE visibility = 'public' AND archived_at IS NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS zones_public_category_idx
  ON zones (category, created_at DESC, id DESC)
  WHERE visibility = 'public' AND archived_at IS NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS zones_owner_idx ON zones (owner_id);

CREATE INDEX IF NOT EXISTS zones_archived_idx ON zones (archived_at) WHERE archived_at IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS zone_members_one_owner_idx ON zone_members (zone_id) WHERE role = 'owner';

CREATE INDEX IF NOT EXISTS zone_members_user_idx ON zone_members (user_id);

CREATE INDEX IF NOT EXISTS zone_members_role_idx ON zone_members (zone_id, role);

CREATE INDEX IF NOT EXISTS zone_invites_zone_idx ON zone_invites (zone_id, created_at DESC);

CREATE INDEX IF NOT EXISTS zone_invites_creator_idx ON zone_invites (created_by);

CREATE INDEX IF NOT EXISTS zone_invites_expires_idx ON zone_invites (expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS zone_join_requests_one_pending_idx
  ON zone_join_requests (zone_id, user_id) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS zone_join_requests_zone_status_idx
  ON zone_join_requests (zone_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS zone_join_requests_user_idx ON zone_join_requests (user_id, status);

CREATE INDEX IF NOT EXISTS zone_locations_coarse_idx
  ON zone_locations (lat_coarse, lng_coarse) WHERE lat_coarse IS NOT NULL;

CREATE INDEX IF NOT EXISTS zone_locations_geohash_idx
  ON zone_locations (geohash) WHERE geohash IS NOT NULL;

CREATE INDEX IF NOT EXISTS ulp_people_radar_idx
  ON user_location_preferences (lat_coarse, lng_coarse)
  WHERE people_radar_opt_in = true AND discovery_enabled = true AND lat_coarse IS NOT NULL;

CREATE INDEX IF NOT EXISTS saved_places_user_idx ON saved_places (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS geocode_cache_expires_idx ON geocode_cache (expires_at);

CREATE INDEX IF NOT EXISTS uploaded_assets_owner_idx ON uploaded_assets (owner_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS uploaded_assets_parent_idx ON uploaded_assets (parent_type, parent_id);

CREATE INDEX IF NOT EXISTS uploaded_assets_status_idx ON uploaded_assets (status);

COMMIT;

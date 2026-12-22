-- Migration 4: Phase 2 indexes (mirrors the Phase 2 section of db/indexes.db)

-- Up Migration

-- Zonbify Phase 2 indexes and partial unique constraints
-- Run after the Phase 2 schema section in db/schema.db. Mirrored in the Phase 2 section of db/indexes.db

BEGIN;

-- Zones ----------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS zones_slug_key ON zones (slug);
CREATE INDEX IF NOT EXISTS zones_public_active_idx
  ON zones (created_at DESC, id DESC)
  WHERE visibility = 'public' AND archived_at IS NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS zones_public_category_idx
  ON zones (category, created_at DESC, id DESC)
  WHERE visibility = 'public' AND archived_at IS NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS zones_owner_idx ON zones (owner_id);
CREATE INDEX IF NOT EXISTS zones_archived_idx ON zones (archived_at) WHERE archived_at IS NOT NULL;

-- Zone membership, roles, invites, join requests ------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS zone_members_one_owner_idx ON zone_members (zone_id) WHERE role = 'owner';
CREATE INDEX IF NOT EXISTS zone_members_user_idx ON zone_members (user_id);
CREATE INDEX IF NOT EXISTS zone_members_role_idx ON zone_members (zone_id, role);
CREATE INDEX IF NOT EXISTS zone_rules_zone_idx ON zone_rules (zone_id, position);
CREATE INDEX IF NOT EXISTS zone_invites_zone_idx ON zone_invites (zone_id, created_at DESC);
CREATE INDEX IF NOT EXISTS zone_invites_creator_idx ON zone_invites (created_by);
CREATE INDEX IF NOT EXISTS zone_invites_expires_idx ON zone_invites (expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS zone_join_requests_one_pending_idx
  ON zone_join_requests (zone_id, user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS zone_join_requests_zone_status_idx
  ON zone_join_requests (zone_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS zone_join_requests_user_idx ON zone_join_requests (user_id, status);

-- Discovery / coarse locations ------------------------------------------------
CREATE INDEX IF NOT EXISTS zone_locations_coarse_idx
  ON zone_locations (lat_coarse, lng_coarse) WHERE lat_coarse IS NOT NULL;
CREATE INDEX IF NOT EXISTS zone_locations_geohash_idx
  ON zone_locations (geohash) WHERE geohash IS NOT NULL;
CREATE INDEX IF NOT EXISTS activity_locations_coarse_idx
  ON activity_locations (lat_coarse, lng_coarse) WHERE lat_coarse IS NOT NULL;
CREATE INDEX IF NOT EXISTS activity_locations_geohash_idx
  ON activity_locations (geohash) WHERE geohash IS NOT NULL;
CREATE INDEX IF NOT EXISTS ulp_people_radar_idx
  ON user_location_preferences (lat_coarse, lng_coarse)
  WHERE people_radar_opt_in = true AND discovery_enabled = true AND lat_coarse IS NOT NULL;
CREATE INDEX IF NOT EXISTS saved_places_user_idx ON saved_places (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS geocode_cache_expires_idx ON geocode_cache (expires_at);

-- Safety ----------------------------------------------------------------------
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

-- Uploads ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS uploaded_assets_owner_idx ON uploaded_assets (owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS uploaded_assets_parent_idx ON uploaded_assets (parent_type, parent_id);
CREATE INDEX IF NOT EXISTS uploaded_assets_status_idx ON uploaded_assets (status);

-- Activities ------------------------------------------------------------------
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

-- Down Migration

SELECT 1;

-- Migration 3: Phase 2 schema (mirrors db/phase2_schema.db)

-- Up Migration

-- Zonbify Phase 2 schema: Zones, discovery, safety, uploads, activities
-- Pure PostgreSQL (no PostGIS). Run order: schema.db -> indexes.db -> seed.db -> phase2_schema.db -> phase2_indexes.db
-- Mirrored in db/migrations/1729000000002_phase2_schema.sql

BEGIN;

-- ---------------------------------------------------------------------------
-- Uploaded assets (opaque IDs, server-owned public IDs, quota tracking)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uploaded_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  parent_type text,
  parent_id uuid,
  provider text NOT NULL DEFAULT 'cloudinary',
  provider_public_id text NOT NULL UNIQUE,
  folder text NOT NULL,
  format text,
  bytes integer,
  width integer,
  height integer,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT uploaded_assets_purpose_check CHECK (purpose IN ('zone_cover')),
  CONSTRAINT uploaded_assets_parent_type_check CHECK (parent_type IS NULL OR parent_type IN ('zone')),
  CONSTRAINT uploaded_assets_parent_shape CHECK (
    (parent_type IS NULL AND parent_id IS NULL) OR (parent_type IS NOT NULL AND parent_id IS NOT NULL)
  ),
  CONSTRAINT uploaded_assets_provider_check CHECK (provider IN ('cloudinary')),
  CONSTRAINT uploaded_assets_status_check CHECK (status IN ('pending', 'completed', 'rejected', 'deleted')),
  CONSTRAINT uploaded_assets_bytes_check CHECK (bytes IS NULL OR (bytes > 0 AND bytes <= 52428800)),
  CONSTRAINT uploaded_assets_dims_check CHECK (
    (width IS NULL AND height IS NULL) OR (width > 0 AND height > 0)
  )
);

-- ---------------------------------------------------------------------------
-- Zones
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  purpose text NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  cover_asset_id uuid,
  visibility text NOT NULL DEFAULT 'public',
  join_policy text NOT NULL DEFAULT 'open',
  scope text NOT NULL DEFAULT 'local',
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  member_permissions jsonb NOT NULL DEFAULT '{"canCreateActivities": false, "canInviteMembers": false}'::jsonb,
  safety_guidance text NOT NULL,
  archived_at timestamptz,
  archived_by uuid REFERENCES users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zones_name_len CHECK (char_length(name) BETWEEN 3 AND 80),
  CONSTRAINT zones_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 3 AND 60),
  CONSTRAINT zones_purpose_len CHECK (char_length(purpose) BETWEEN 10 AND 160),
  CONSTRAINT zones_category_len CHECK (char_length(category) BETWEEN 2 AND 40),
  CONSTRAINT zones_description_len CHECK (char_length(description) BETWEEN 20 AND 2000),
  CONSTRAINT zones_safety_len CHECK (char_length(safety_guidance) BETWEEN 20 AND 1000),
  CONSTRAINT zones_visibility_check CHECK (visibility IN ('public', 'unlisted', 'private')),
  CONSTRAINT zones_join_policy_check CHECK (join_policy IN ('open', 'request', 'invite_only')),
  CONSTRAINT zones_scope_check CHECK (scope IN ('local', 'global')),
  CONSTRAINT zones_member_permissions_object CHECK (jsonb_typeof(member_permissions) = 'object'),
  CONSTRAINT zones_cover_asset_fk FOREIGN KEY (cover_asset_id) REFERENCES uploaded_assets(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS zone_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  title text NOT NULL,
  body text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zone_rules_position_non_negative CHECK (position >= 0),
  CONSTRAINT zone_rules_title_len CHECK (char_length(title) BETWEEN 2 AND 80),
  CONSTRAINT zone_rules_body_len CHECK (char_length(body) BETWEEN 2 AND 500),
  CONSTRAINT zone_rules_position_unique UNIQUE (zone_id, position)
);

CREATE TABLE IF NOT EXISTS zone_members (
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (zone_id, user_id),
  CONSTRAINT zone_members_role_check CHECK (role IN ('owner', 'leader', 'moderator', 'member'))
);

CREATE TABLE IF NOT EXISTS zone_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'member',
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  declined_by uuid REFERENCES users(id) ON DELETE SET NULL,
  declined_at timestamptz,
  accepted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zone_invites_role_check CHECK (role IN ('leader', 'moderator', 'member')),
  CONSTRAINT zone_invites_expiry_check CHECK (expires_at > created_at),
  CONSTRAINT zone_invites_token_len CHECK (char_length(token_hash) = 64)
);

CREATE TABLE IF NOT EXISTS zone_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message text,
  status text NOT NULL DEFAULT 'pending',
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zone_join_requests_status_check CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
  CONSTRAINT zone_join_requests_message_len CHECK (message IS NULL OR char_length(message) <= 300)
);

-- ---------------------------------------------------------------------------
-- Discovery and coarse locations (never exact user coordinates)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_location_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  discovery_enabled boolean NOT NULL DEFAULT true,
  people_radar_opt_in boolean NOT NULL DEFAULT false,
  source text,
  city_label text,
  area_label text,
  country_code text,
  lat_coarse numeric(5, 2),
  lng_coarse numeric(6, 2),
  geohash text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ulp_source_check CHECK (source IS NULL OR source IN ('manual', 'device', 'global')),
  CONSTRAINT ulp_lat_range CHECK (lat_coarse IS NULL OR lat_coarse BETWEEN -90 AND 90),
  CONSTRAINT ulp_lng_range CHECK (lng_coarse IS NULL OR lng_coarse BETWEEN -180 AND 180),
  CONSTRAINT ulp_pair CHECK ((lat_coarse IS NULL) = (lng_coarse IS NULL)),
  CONSTRAINT ulp_geohash_format CHECK (geohash IS NULL OR geohash ~ '^[0123456789bcdefghjkmnpqrstuvwxyz]{1,5}$'),
  CONSTRAINT ulp_city_len CHECK (city_label IS NULL OR char_length(city_label) <= 80),
  CONSTRAINT ulp_area_len CHECK (area_label IS NULL OR char_length(area_label) <= 80),
  CONSTRAINT ulp_country_format CHECK (country_code IS NULL OR country_code ~ '^[A-Za-z]{2}$')
);

CREATE TABLE IF NOT EXISTS geocode_cache (
  query_key text PRIMARY KEY,
  label text NOT NULL,
  area_label text,
  country_code text,
  lat_coarse numeric(5, 2) NOT NULL,
  lng_coarse numeric(6, 2) NOT NULL,
  provider text NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  CONSTRAINT geocode_cache_lat_range CHECK (lat_coarse BETWEEN -90 AND 90),
  CONSTRAINT geocode_cache_lng_range CHECK (lng_coarse BETWEEN -180 AND 180),
  CONSTRAINT geocode_cache_country_format CHECK (country_code IS NULL OR country_code ~ '^[A-Za-z]{2}$')
);

CREATE TABLE IF NOT EXISTS zone_locations (
  zone_id uuid PRIMARY KEY REFERENCES zones(id) ON DELETE CASCADE,
  is_online boolean NOT NULL DEFAULT false,
  area_label text,
  country_code text,
  lat_coarse numeric(5, 2),
  lng_coarse numeric(6, 2),
  geohash text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zone_locations_lat_range CHECK (lat_coarse IS NULL OR lat_coarse BETWEEN -90 AND 90),
  CONSTRAINT zone_locations_lng_range CHECK (lng_coarse IS NULL OR lng_coarse BETWEEN -180 AND 180),
  CONSTRAINT zone_locations_pair CHECK ((lat_coarse IS NULL) = (lng_coarse IS NULL)),
  CONSTRAINT zone_locations_geohash_format CHECK (geohash IS NULL OR geohash ~ '^[0123456789bcdefghjkmnpqrstuvwxyz]{1,5}$'),
  CONSTRAINT zone_locations_area_len CHECK (area_label IS NULL OR char_length(area_label) <= 80),
  CONSTRAINT zone_locations_country_format CHECK (country_code IS NULL OR country_code ~ '^[A-Za-z]{2}$')
);

CREATE TABLE IF NOT EXISTS saved_places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label text NOT NULL,
  area_label text,
  country_code text,
  lat_coarse numeric(5, 2) NOT NULL,
  lng_coarse numeric(6, 2) NOT NULL,
  geohash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_places_label_len CHECK (char_length(label) BETWEEN 2 AND 80),
  CONSTRAINT saved_places_lat_range CHECK (lat_coarse BETWEEN -90 AND 90),
  CONSTRAINT saved_places_lng_range CHECK (lng_coarse BETWEEN -180 AND 180),
  CONSTRAINT saved_places_label_unique UNIQUE (user_id, label)
);

-- ---------------------------------------------------------------------------
-- Safety basics: reports (intake only), blocks, mutes
-- ---------------------------------------------------------------------------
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
  CONSTRAINT reports_target_type_check CHECK (target_type IN ('user', 'zone', 'activity')),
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

-- ---------------------------------------------------------------------------
-- Activities
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE RESTRICT,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  quest_id uuid,
  skill_path_id uuid,
  project_id uuid,
  title text NOT NULL,
  description text NOT NULL,
  format text NOT NULL,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  timezone text NOT NULL,
  host_label text,
  capacity integer,
  eligibility text,
  category text NOT NULL,
  accessibility text[] NOT NULL DEFAULT '{}',
  safety_notes text NOT NULL,
  cancellation_policy text NOT NULL,
  venue_visibility text NOT NULL DEFAULT 'rsvp',
  status text NOT NULL DEFAULT 'published',
  cancelled_at timestamptz,
  cancelled_by uuid REFERENCES users(id) ON DELETE SET NULL,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT activities_format_check CHECK (format IN ('online', 'offline', 'hybrid')),
  CONSTRAINT activities_venue_visibility_check CHECK (venue_visibility IN ('public', 'members', 'rsvp')),
  CONSTRAINT activities_status_check CHECK (status IN ('published', 'cancelled')),
  CONSTRAINT activities_time_order CHECK (start_at < end_at),
  CONSTRAINT activities_capacity_non_negative CHECK (capacity IS NULL OR capacity >= 0),
  CONSTRAINT activities_title_len CHECK (char_length(title) BETWEEN 3 AND 120),
  CONSTRAINT activities_description_len CHECK (char_length(description) BETWEEN 10 AND 3000),
  CONSTRAINT activities_safety_len CHECK (char_length(safety_notes) BETWEEN 20 AND 1000),
  CONSTRAINT activities_policy_len CHECK (char_length(cancellation_policy) BETWEEN 5 AND 500),
  CONSTRAINT activities_timezone_len CHECK (char_length(timezone) BETWEEN 3 AND 64),
  CONSTRAINT activities_category_len CHECK (char_length(category) BETWEEN 2 AND 40),
  CONSTRAINT activities_eligibility_len CHECK (eligibility IS NULL OR char_length(eligibility) <= 300),
  CONSTRAINT activities_host_label_len CHECK (host_label IS NULL OR char_length(host_label) BETWEEN 2 AND 80),
  CONSTRAINT activities_accessibility_len CHECK (cardinality(accessibility) <= 8),
  CONSTRAINT activities_cancel_shape CHECK (
    status <> 'cancelled' OR (cancelled_at IS NOT NULL AND cancel_reason IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS activity_locations (
  activity_id uuid PRIMARY KEY REFERENCES activities(id) ON DELETE CASCADE,
  area_label text,
  country_code text,
  lat_coarse numeric(5, 2),
  lng_coarse numeric(6, 2),
  geohash text,
  exact_venue_name text,
  exact_venue_address text,
  exact_venue_notes text,
  online_join_url text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT activity_locations_lat_range CHECK (lat_coarse IS NULL OR lat_coarse BETWEEN -90 AND 90),
  CONSTRAINT activity_locations_lng_range CHECK (lng_coarse IS NULL OR lng_coarse BETWEEN -180 AND 180),
  CONSTRAINT activity_locations_pair CHECK ((lat_coarse IS NULL) = (lng_coarse IS NULL)),
  CONSTRAINT activity_locations_geohash_format CHECK (geohash IS NULL OR geohash ~ '^[0123456789bcdefghjkmnpqrstuvwxyz]{1,5}$'),
  CONSTRAINT activity_locations_area_len CHECK (area_label IS NULL OR char_length(area_label) <= 80),
  CONSTRAINT activity_locations_country_format CHECK (country_code IS NULL OR country_code ~ '^[A-Za-z]{2}$'),
  CONSTRAINT activity_locations_online_url_len CHECK (online_join_url IS NULL OR char_length(online_join_url) <= 500)
);

CREATE TABLE IF NOT EXISTS activity_rsvps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'going',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  CONSTRAINT activity_rsvps_status_check CHECK (status IN ('going', 'cancelled')),
  CONSTRAINT activity_rsvps_unique UNIQUE (activity_id, user_id)
);

CREATE TABLE IF NOT EXISTS activity_attendance (
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  marked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  attended boolean NOT NULL DEFAULT true,
  marked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (activity_id, user_id)
);

-- ---------------------------------------------------------------------------
-- updated_at triggers (reuse set_updated_at from Phase 1)
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS zones_set_updated_at ON zones;
CREATE TRIGGER zones_set_updated_at BEFORE UPDATE ON zones
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_rules_set_updated_at ON zone_rules;
CREATE TRIGGER zone_rules_set_updated_at BEFORE UPDATE ON zone_rules
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_members_set_updated_at ON zone_members;
CREATE TRIGGER zone_members_set_updated_at BEFORE UPDATE ON zone_members
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_join_requests_set_updated_at ON zone_join_requests;
CREATE TRIGGER zone_join_requests_set_updated_at BEFORE UPDATE ON zone_join_requests
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_locations_set_updated_at ON zone_locations;
CREATE TRIGGER zone_locations_set_updated_at BEFORE UPDATE ON zone_locations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS activities_set_updated_at ON activities;
CREATE TRIGGER activities_set_updated_at BEFORE UPDATE ON activities
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS activity_locations_set_updated_at ON activity_locations;
CREATE TRIGGER activity_locations_set_updated_at BEFORE UPDATE ON activity_locations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS activity_rsvps_set_updated_at ON activity_rsvps;
CREATE TRIGGER activity_rsvps_set_updated_at BEFORE UPDATE ON activity_rsvps
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS user_location_preferences_set_updated_at ON user_location_preferences;
CREATE TRIGGER user_location_preferences_set_updated_at BEFORE UPDATE ON user_location_preferences
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;

-- Down Migration

BEGIN;
DROP TABLE IF EXISTS activity_attendance;
DROP TABLE IF EXISTS activity_rsvps;
DROP TABLE IF EXISTS activity_locations;
DROP TABLE IF EXISTS activities;
DROP TABLE IF EXISTS mutes;
DROP TABLE IF EXISTS blocks;
DROP TABLE IF EXISTS reports;
DROP TABLE IF EXISTS saved_places;
DROP TABLE IF EXISTS zone_locations;
DROP TABLE IF EXISTS geocode_cache;
DROP TABLE IF EXISTS user_location_preferences;
DROP TABLE IF EXISTS zone_join_requests;
DROP TABLE IF EXISTS zone_invites;
DROP TABLE IF EXISTS zone_members;
DROP TABLE IF EXISTS zone_rules;
ALTER TABLE zones DROP CONSTRAINT IF EXISTS zones_cover_asset_fk;
DROP TABLE IF EXISTS zones;
DROP TABLE IF EXISTS uploaded_assets;
COMMIT;

-- Zonbify schema: Zones, membership, invites, discovery and coarse locations.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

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

COMMIT;

-- Zonbify schema: Community activities, RSVPs and attendance.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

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

COMMIT;

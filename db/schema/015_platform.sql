-- Zonbify schema: Platform categories, badge definitions, templates, flags and announcements.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE TABLE IF NOT EXISTS platform_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  value text NOT NULL,
  label text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_categories_kind_check CHECK (kind IN ('zone', 'problem', 'quest', 'game')),
  CONSTRAINT platform_categories_value_len CHECK (char_length(value) BETWEEN 2 AND 40),
  CONSTRAINT platform_categories_label_len CHECK (char_length(label) BETWEEN 2 AND 80),
  CONSTRAINT platform_categories_unique UNIQUE (kind, value)
);

CREATE TABLE IF NOT EXISTS badge_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  name text NOT NULL,
  description text NOT NULL,
  criteria jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_required boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT badge_definitions_key_format CHECK (key ~ '^[a-z0-9_]{2,60}$'),
  CONSTRAINT badge_definitions_version_check CHECK (version >= 1),
  CONSTRAINT badge_definitions_name_len CHECK (char_length(name) BETWEEN 2 AND 80),
  CONSTRAINT badge_definitions_desc_len CHECK (char_length(description) BETWEEN 3 AND 500),
  CONSTRAINT badge_definitions_criteria_object CHECK (jsonb_typeof(criteria) = 'object'),
  CONSTRAINT badge_definitions_key_version_unique UNIQUE (key, version)
);

CREATE TABLE IF NOT EXISTS platform_quest_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL,
  defaults jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_quest_templates_key_format CHECK (key ~ '^[a-z0-9-]{2,60}$'),
  CONSTRAINT platform_quest_templates_title_len CHECK (char_length(title) BETWEEN 3 AND 120),
  CONSTRAINT platform_quest_templates_desc_len CHECK (char_length(description) BETWEEN 10 AND 2000),
  CONSTRAINT platform_quest_templates_defaults_object CHECK (jsonb_typeof(defaults) = 'object')
);

CREATE TABLE IF NOT EXISTS feature_flags (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  description text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feature_flags_key_format CHECK (key ~ '^[a-z0-9_]{2,60}$')
);

CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body text NOT NULL,
  tone text NOT NULL DEFAULT 'info',
  active boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT announcements_body_len CHECK (char_length(body) BETWEEN 3 AND 500),
  CONSTRAINT announcements_tone_check CHECK (tone IN ('info', 'warning', 'success')),
  CONSTRAINT announcements_window_check CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at)
);

COMMIT;

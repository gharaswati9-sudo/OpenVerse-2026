-- Migration 1: Phase 1 schema (mirrors the split files under db/schema/)

BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  email text UNIQUE,
  "emailVerified" timestamptz,
  image text,
  username text UNIQUE,
  display_name text,
  bio text,
  city_label text,
  links jsonb NOT NULL DEFAULT '[]'::jsonb,
  age_confirmed_at timestamptz,
  onboarded_at timestamptz,
  platform_role text NOT NULL DEFAULT 'member',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_username_format CHECK (
    username IS NULL OR (username ~ '^[a-z0-9_]{3,30}$')
  ),
  CONSTRAINT users_display_name_len CHECK (
    display_name IS NULL OR char_length(display_name) BETWEEN 2 AND 60
  ),
  CONSTRAINT users_bio_len CHECK (bio IS NULL OR char_length(bio) <= 280),
  CONSTRAINT users_city_label_len CHECK (city_label IS NULL OR char_length(city_label) <= 80),
  CONSTRAINT users_platform_role_check CHECK (platform_role IN ('member', 'moderator', 'admin')),
  CONSTRAINT users_links_array CHECK (jsonb_typeof(links) = 'array')
);

CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  provider text NOT NULL,
  "providerAccountId" text NOT NULL,
  refresh_token text,
  access_token text,
  expires_at bigint,
  token_type text,
  scope text,
  id_token text,
  session_state text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT accounts_provider_account_unique UNIQUE (provider, "providerAccountId")
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "sessionToken" text NOT NULL UNIQUE,
  "userId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS verification_token (
  identifier text NOT NULL,
  token text NOT NULL,
  expires timestamptz NOT NULL,
  PRIMARY KEY (identifier, token)
);

CREATE TABLE IF NOT EXISTS skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT skills_name_len CHECK (char_length(name) BETWEEN 2 AND 60),
  CONSTRAINT skills_slug_format CHECK (slug ~ '^[a-z0-9-]{2,60}$')
);

CREATE TABLE IF NOT EXISTS user_skills (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  level text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, skill_id),
  CONSTRAINT user_skills_level_check CHECK (level IN ('learning', 'beginner', 'intermediate', 'advanced'))
);

CREATE TABLE IF NOT EXISTS user_interests (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interest text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, interest),
  CONSTRAINT user_interests_len CHECK (char_length(interest) BETWEEN 2 AND 40)
);

CREATE TABLE IF NOT EXISTS user_privacy_settings (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  field text NOT NULL,
  visibility text NOT NULL DEFAULT 'public',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, field),
  CONSTRAINT user_privacy_field_check CHECK (
    field IN ('bio', 'city_label', 'interests', 'skills', 'links', 'avatar')
  ),
  CONSTRAINT user_privacy_visibility_check CHECK (
    visibility IN ('public', 'zone_members', 'private')
  )
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start),
  CONSTRAINT rate_limits_count_non_negative CHECK (count >= 0)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS job_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_outbox_status_check CHECK (status IN ('pending', 'processing', 'done', 'failed')),
  CONSTRAINT job_outbox_attempts_non_negative CHECK (attempts >= 0)
);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS users_set_updated_at ON users;
CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS user_skills_set_updated_at ON user_skills;
CREATE TRIGGER user_skills_set_updated_at
BEFORE UPDATE ON user_skills
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS job_outbox_set_updated_at ON job_outbox;
CREATE TRIGGER job_outbox_set_updated_at
BEFORE UPDATE ON job_outbox
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;

-- Zonbify schema: Users and Auth.js adapter tables.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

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
  suspended_until timestamptz,
  discovery_restricted_until timestamptz,
  deleted_at timestamptz,
  anonymized_at timestamptz,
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

COMMIT;

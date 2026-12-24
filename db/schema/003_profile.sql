-- Zonbify schema: Skills, user profile details and privacy settings.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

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

COMMIT;

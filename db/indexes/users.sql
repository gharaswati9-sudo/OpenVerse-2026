-- Zonbify indexes: Auth, user profile and privacy indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS accounts_user_id_idx ON accounts ("userId");

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions ("userId");

CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions (expires);

CREATE INDEX IF NOT EXISTS verification_token_expires_idx ON verification_token (expires);

CREATE INDEX IF NOT EXISTS user_skills_skill_id_idx ON user_skills (skill_id);

CREATE INDEX IF NOT EXISTS user_interests_created_at_idx ON user_interests (created_at);

CREATE INDEX IF NOT EXISTS users_created_at_idx ON users (created_at);

CREATE INDEX IF NOT EXISTS users_suspended_idx
  ON users (suspended_until) WHERE suspended_until IS NOT NULL;

CREATE INDEX IF NOT EXISTS users_deleted_idx
  ON users (deleted_at) WHERE deleted_at IS NOT NULL;

COMMIT;

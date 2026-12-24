-- Migration 2: Phase 1 indexes and reference skills (mirrors the split files under db/indexes/ and db/seeds/)

BEGIN;

CREATE INDEX IF NOT EXISTS accounts_user_id_idx ON accounts ("userId");
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions ("userId");
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions (expires);
CREATE INDEX IF NOT EXISTS verification_token_expires_idx ON verification_token (expires);
CREATE INDEX IF NOT EXISTS user_skills_skill_id_idx ON user_skills (skill_id);
CREATE INDEX IF NOT EXISTS user_interests_created_at_idx ON user_interests (created_at);
CREATE INDEX IF NOT EXISTS user_privacy_settings_user_id_idx ON user_privacy_settings (user_id);
CREATE INDEX IF NOT EXISTS rate_limits_window_start_idx ON rate_limits (window_start);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS job_outbox_status_available_idx ON job_outbox (status, available_at);
CREATE INDEX IF NOT EXISTS users_created_at_idx ON users (created_at);

INSERT INTO skills (name, slug) VALUES
  ('Web development', 'web-development'),
  ('JavaScript', 'javascript'),
  ('TypeScript', 'typescript'),
  ('Python', 'python'),
  ('UI design', 'ui-design'),
  ('Graphic design', 'graphic-design'),
  ('Public speaking', 'public-speaking'),
  ('Project management', 'project-management'),
  ('Community organizing', 'community-organizing'),
  ('Photography', 'photography'),
  ('Video editing', 'video-editing'),
  ('Data analysis', 'data-analysis'),
  ('Writing', 'writing'),
  ('Marketing', 'marketing'),
  ('Event planning', 'event-planning'),
  ('Sustainability', 'sustainability'),
  ('Electronics', 'electronics'),
  ('3D printing', '3d-printing'),
  ('Fundraising', 'fundraising'),
  ('Facilitation', 'facilitation')
ON CONFLICT (name) DO NOTHING;

COMMIT;

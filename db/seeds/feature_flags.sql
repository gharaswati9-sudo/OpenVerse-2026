-- Zonbify seed: default feature flags.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

INSERT INTO feature_flags (key, enabled, description) VALUES
  ('quest_games', true, 'Community quest game events and in-app single-player games.'),
  ('email_notifications', true, 'Transactional email delivery from the job outbox when RESEND_API_KEY is configured.')
ON CONFLICT (key) DO NOTHING;

COMMIT;

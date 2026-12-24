-- Zonbify seed: default badge definitions.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

INSERT INTO badges (key, name, description, version, criteria, evidence_required) VALUES
  ('quest_completed', 'Quest finisher', 'Completed an approved quest submission with verified evidence.', 1, '{"type":"approved_submission"}'::jsonb, true)
ON CONFLICT (key) DO NOTHING;

COMMIT;

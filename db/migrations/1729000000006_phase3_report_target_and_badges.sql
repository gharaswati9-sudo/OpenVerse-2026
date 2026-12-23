-- Migration 6: Phase 3 report target for problems and seed badge definition

BEGIN;

ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
ALTER TABLE reports ADD CONSTRAINT reports_target_type_check
  CHECK (target_type IN ('user', 'zone', 'activity', 'problem'));

INSERT INTO badges (key, name, description, version, criteria, evidence_required) VALUES
  ('quest_completed', 'Quest finisher', 'Completed an approved quest submission with verified evidence.', 1, '{"type":"approved_submission"}'::jsonb, true)
ON CONFLICT (key) DO NOTHING;

COMMIT;

-- Migration 7: problem attachments and submission evidence upload purposes

BEGIN;

ALTER TABLE uploaded_assets DROP CONSTRAINT IF EXISTS uploaded_assets_purpose_check;
ALTER TABLE uploaded_assets ADD CONSTRAINT uploaded_assets_purpose_check
  CHECK (purpose IN ('zone_cover','problem_attachment','submission_evidence'));

ALTER TABLE uploaded_assets DROP CONSTRAINT IF EXISTS uploaded_assets_parent_type_check;
ALTER TABLE uploaded_assets ADD CONSTRAINT uploaded_assets_parent_type_check
  CHECK (parent_type IS NULL OR parent_type IN ('zone','problem','submission'));

CREATE TABLE IF NOT EXISTS problem_assets (
  problem_id uuid NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  uploaded_asset_id uuid NOT NULL REFERENCES uploaded_assets(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (problem_id, uploaded_asset_id),
  CONSTRAINT problem_assets_position_non_negative CHECK (position >= 0)
);

COMMIT;

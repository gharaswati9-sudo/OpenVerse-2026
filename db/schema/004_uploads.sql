-- Zonbify schema: Uploaded asset records and quota tracking.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE TABLE IF NOT EXISTS uploaded_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  parent_type text,
  parent_id uuid,
  provider text NOT NULL DEFAULT 'cloudinary',
  provider_public_id text NOT NULL UNIQUE,
  folder text NOT NULL,
  format text,
  bytes integer,
  width integer,
  height integer,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT uploaded_assets_purpose_check CHECK (purpose IN ('zone_cover', 'problem_attachment', 'submission_evidence')),
  CONSTRAINT uploaded_assets_parent_type_check CHECK (parent_type IS NULL OR parent_type IN ('zone', 'problem', 'submission')),
  CONSTRAINT uploaded_assets_parent_shape CHECK (
    (parent_type IS NULL AND parent_id IS NULL) OR (parent_type IS NOT NULL AND parent_id IS NOT NULL)
  ),
  CONSTRAINT uploaded_assets_provider_check CHECK (provider IN ('cloudinary')),
  CONSTRAINT uploaded_assets_status_check CHECK (status IN ('pending', 'completed', 'rejected', 'deleted')),
  CONSTRAINT uploaded_assets_bytes_check CHECK (bytes IS NULL OR (bytes > 0 AND bytes <= 52428800)),
  CONSTRAINT uploaded_assets_dims_check CHECK (
    (width IS NULL AND height IS NULL) OR (width > 0 AND height > 0)
  )
);

COMMIT;

-- Zonbify schema: Privacy export and deletion request workflow.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE TABLE IF NOT EXISTS data_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending_confirmation',
  confirmation_token_hash text UNIQUE,
  confirmed_at timestamptz,
  scheduled_for timestamptz,
  processing_started_at timestamptz,
  completed_at timestamptz,
  result jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT data_requests_type_check CHECK (request_type IN ('export', 'deletion')),
  CONSTRAINT data_requests_status_check CHECK (
    status IN ('pending_confirmation', 'scheduled', 'processing', 'completed', 'failed', 'cancelled')
  ),
  CONSTRAINT data_requests_result_object CHECK (result IS NULL OR jsonb_typeof(result) = 'object'),
  CONSTRAINT data_requests_error_len CHECK (error IS NULL OR char_length(error) <= 1000)
);

COMMIT;

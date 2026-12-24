-- Zonbify schema: Moderation cases, actions and appeals.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE TABLE IF NOT EXISTS moderation_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid UNIQUE REFERENCES reports(id) ON DELETE SET NULL,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'open',
  priority text NOT NULL DEFAULT 'normal',
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  CONSTRAINT moderation_cases_target_type_check CHECK (
    target_type IN ('user', 'zone', 'activity', 'problem', 'post', 'comment', 'quest', 'submission', 'game_event')
  ),
  CONSTRAINT moderation_cases_status_check CHECK (status IN ('open', 'in_review', 'resolved', 'dismissed')),
  CONSTRAINT moderation_cases_priority_check CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  CONSTRAINT moderation_cases_resolution_len CHECK (resolution_note IS NULL OR char_length(resolution_note) BETWEEN 3 AND 2000)
);

CREATE TABLE IF NOT EXISTS moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid REFERENCES moderation_cases(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action_type text NOT NULL,
  target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_type text,
  target_id uuid,
  zone_id uuid REFERENCES zones(id) ON DELETE SET NULL,
  reason text NOT NULL,
  expires_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT moderation_actions_type_check CHECK (
    action_type IN (
      'hide_content', 'remove_content', 'warn', 'remove_member', 'restrict_zone',
      'suspend_account', 'restrict_discovery', 'escalate', 'dismiss', 'note'
    )
  ),
  CONSTRAINT moderation_actions_reason_len CHECK (char_length(reason) BETWEEN 3 AND 1000),
  CONSTRAINT moderation_actions_metadata_object CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE TABLE IF NOT EXISTS appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_id uuid NOT NULL REFERENCES moderation_actions(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  case_id uuid REFERENCES moderation_cases(id) ON DELETE SET NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  reviewer_id uuid REFERENCES users(id) ON DELETE SET NULL,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT appeals_reason_len CHECK (char_length(reason) BETWEEN 10 AND 2000),
  CONSTRAINT appeals_status_check CHECK (status IN ('open', 'reviewing', 'upheld', 'overturned', 'dismissed')),
  CONSTRAINT appeals_resolution_len CHECK (resolution_note IS NULL OR char_length(resolution_note) BETWEEN 3 AND 2000)
);

COMMIT;

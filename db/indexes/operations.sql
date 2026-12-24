-- Zonbify indexes: Rate limit, audit and outbox indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS rate_limits_window_start_idx ON rate_limits (window_start);

CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs (actor_user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS job_outbox_status_available_idx ON job_outbox (status, available_at, id);

CREATE INDEX IF NOT EXISTS rate_limit_events_policy_time_idx
  ON rate_limit_events (policy_key, occurred_at DESC);

CREATE INDEX IF NOT EXISTS rate_limit_events_time_idx
  ON rate_limit_events (occurred_at DESC);

CREATE INDEX IF NOT EXISTS audit_logs_entity_idx
  ON audit_logs (entity_type, entity_id, created_at DESC);

COMMIT;

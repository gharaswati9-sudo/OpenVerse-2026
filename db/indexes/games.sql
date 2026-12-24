-- Zonbify indexes: Game catalog, event, session, score and adjustment indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS games_active_sort_idx
  ON games (active, sort_order, name);

CREATE INDEX IF NOT EXISTS game_events_zone_start_idx
  ON game_events (zone_id, starts_at, id);

CREATE INDEX IF NOT EXISTS game_events_start_idx
  ON game_events (starts_at, id) WHERE status = 'published';

CREATE INDEX IF NOT EXISTS game_events_game_idx
  ON game_events (game_id, starts_at DESC);

CREATE INDEX IF NOT EXISTS game_events_created_by_idx
  ON game_events (created_by, created_at DESC);

CREATE INDEX IF NOT EXISTS game_sessions_status_idx
  ON game_sessions (status, expires_at);

CREATE INDEX IF NOT EXISTS game_sessions_user_idx
  ON game_sessions (user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS game_scores_event_best_idx
  ON game_scores (game_event_id, best_score DESC, first_submitted_at ASC);

CREATE INDEX IF NOT EXISTS game_scores_user_idx
  ON game_scores (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS game_score_adjustments_score_idx
  ON game_score_adjustments (game_score_id, created_at DESC);

COMMIT;

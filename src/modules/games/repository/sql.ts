import "server-only";

export const GAME_COLUMNS = `
  id, slug, name, description, rules, game_type, difficulty, config,
  active, sort_order, version, created_by, created_at, updated_at
`;

export const EVENT_SELECT = `
SELECT
  ge.id, ge.zone_id,
  z.name AS zone_name, z.slug AS zone_slug, z.visibility AS zone_visibility,
  z.owner_id AS zone_owner_id, z.archived_at AS zone_archived_at, z.deleted_at AS zone_deleted_at,
  ge.game_id, g.slug AS game_slug, g.name AS game_name, g.game_type,
  g.config AS game_config, g.difficulty AS game_difficulty, g.active AS game_active, g.version AS game_version,
  ge.created_by, u.username AS creator_username, u.display_name AS creator_display_name,
  ge.title, ge.description, ge.eligibility, ge.timezone, ge.starts_at, ge.ends_at,
  ge.submission_opens_at, ge.submission_closes_at, ge.attempt_limit, ge.tie_break,
  ge.recognition, ge.cancellation_policy, ge.status, ge.cancelled_at, ge.cancelled_reason,
  ge.created_at, ge.updated_at,
  (SELECT COUNT(*)::int FROM game_scores gs WHERE gs.game_event_id = ge.id) AS participant_count
FROM game_events ge
JOIN games g ON g.id = ge.game_id
LEFT JOIN zones z ON z.id = ge.zone_id
LEFT JOIN users u ON u.id = ge.created_by
`;

export const SESSION_COLUMNS = `
  id, game_event_id, user_id, game_id, attempt_number, seed, attempt_token_hash,
  move_log, status, score, duration_ms, started_at, expires_at, submitted_at,
  idempotency_key, created_at, updated_at
`;

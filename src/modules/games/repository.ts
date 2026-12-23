import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { GameType } from "@/modules/games/engines";
import type { GameDifficulty } from "@/modules/games/types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export interface GameRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  rules: string;
  game_type: GameType;
  difficulty: GameDifficulty;
  config: Record<string, unknown>;
  active: boolean;
  sort_order: number;
  version: number;
  created_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface GameEventRow {
  id: string;
  zone_id: string | null;
  zone_name: string | null;
  zone_slug: string | null;
  zone_visibility: string | null;
  zone_owner_id: string | null;
  zone_archived_at: Date | string | null;
  zone_deleted_at: Date | string | null;
  game_id: string;
  game_slug: string;
  game_name: string;
  game_type: GameType;
  game_config: Record<string, unknown>;
  game_difficulty: GameDifficulty;
  game_active: boolean;
  game_version: number;
  created_by: string | null;
  creator_username: string | null;
  creator_display_name: string | null;
  title: string;
  description: string;
  eligibility: string | null;
  timezone: string;
  starts_at: Date | string;
  ends_at: Date | string;
  submission_opens_at: Date | string;
  submission_closes_at: Date | string;
  attempt_limit: number;
  tie_break: "best_score_earliest";
  recognition: string;
  cancellation_policy: string;
  status: "draft" | "published" | "cancelled";
  cancelled_at: Date | string | null;
  cancelled_reason: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  participant_count: number;
}

export interface EventCoreRow {
  id: string;
  zone_id: string | null;
  game_id: string;
  game_slug: string;
  game_name: string;
  game_type: GameType;
  game_config: Record<string, unknown>;
  game_active: boolean;
  game_version: number;
  created_by: string | null;
  title: string;
  timezone: string;
  starts_at: Date | string;
  ends_at: Date | string;
  submission_opens_at: Date | string;
  submission_closes_at: Date | string;
  attempt_limit: number;
  status: "draft" | "published" | "cancelled";
  cancelled_at: Date | string | null;
  cancelled_reason: string | null;
}

export interface SessionRow {
  id: string;
  game_event_id: string;
  user_id: string;
  game_id: string;
  attempt_number: number;
  seed: string;
  attempt_token_hash: string;
  move_log: unknown;
  status: "in_progress" | "submitted" | "abandoned" | "expired" | "flagged";
  score: number | null;
  duration_ms: number | null;
  started_at: Date | string;
  expires_at: Date | string;
  submitted_at: Date | string | null;
  idempotency_key: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface ScoreRow {
  id: string;
  game_event_id: string;
  user_id: string;
  game_id: string;
  best_score: number;
  best_session_id: string | null;
  attempts_used: number;
  first_submitted_at: Date | string | null;
  last_submitted_at: Date | string | null;
  updated_at: Date | string;
}

export interface StandingRow {
  id: string;
  user_id: string;
  username: string | null;
  display_name: string | null;
  image: string | null;
  best_score: number;
  attempts_used: number;
  first_submitted_at: Date | string | null;
  last_submitted_at: Date | string | null;
  updated_at: Date | string;
  adjustment_count: number;
}

export interface GameScoreAdjustmentRow {
  id: string;
  game_score_id: string;
  actor_id: string | null;
  previous_score: number;
  new_score: number;
  reason: string;
  created_at: Date | string;
}

export interface ZoneForEventRow {
  id: string;
  name: string;
  slug: string;
  visibility: string;
  owner_id: string;
  archived_at: Date | string | null;
  deleted_at: Date | string | null;
}

export interface UserGameProfileRow {
  id: string;
  age_confirmed_at: Date | string | null;
  onboarded_at: Date | string | null;
  deleted_at: Date | string | null;
  platform_role: "member" | "moderator" | "admin";
}

const GAME_COLUMNS = `
  id, slug, name, description, rules, game_type, difficulty, config,
  active, sort_order, version, created_by, created_at, updated_at
`;

const EVENT_SELECT = `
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

const SESSION_COLUMNS = `
  id, game_event_id, user_id, game_id, attempt_number, seed, attempt_token_hash,
  move_log, status, score, duration_ms, started_at, expires_at, submitted_at,
  idempotency_key, created_at, updated_at
`;

// ---------------------------------------------------------------------------
// Users, Zones and membership helpers
// ---------------------------------------------------------------------------

export async function getPlatformRole(
  userId: string,
): Promise<"member" | "moderator" | "admin" | null> {
  if (!isUuid(userId)) return null;
  const result = await query<{ platform_role: "member" | "moderator" | "admin" }>(
    "SELECT platform_role FROM users WHERE id = $1 AND deleted_at IS NULL",
    [userId],
  );
  return result.rows[0]?.platform_role ?? null;
}

export async function findUserGameProfile(userId: string): Promise<UserGameProfileRow | null> {
  if (!isUuid(userId)) return null;
  const result = await query<UserGameProfileRow>(
    `SELECT id, age_confirmed_at, onboarded_at, deleted_at, platform_role
     FROM users WHERE id = $1`,
    [userId],
  );
  return result.rows[0] ?? null;
}

export async function findZoneForEvent(zoneId: string): Promise<ZoneForEventRow | null> {
  if (!isUuid(zoneId)) return null;
  const result = await query<ZoneForEventRow>(
    `SELECT id, name, slug, visibility, owner_id, archived_at, deleted_at
     FROM zones WHERE id = $1`,
    [zoneId],
  );
  return result.rows[0] ?? null;
}

export async function getZoneMembership(
  zoneId: string,
  userId: string,
): Promise<{ role: "owner" | "leader" | "moderator" | "member" } | null> {
  if (!isUuid(zoneId) || !isUuid(userId)) return null;
  const result = await query<{ role: "owner" | "leader" | "moderator" | "member" }>(
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return result.rows[0] ?? null;
}

export async function getZoneMembershipWithClient(
  client: PoolClient,
  zoneId: string,
  userId: string,
): Promise<{ role: "owner" | "leader" | "moderator" | "member" } | null> {
  if (!isUuid(zoneId) || !isUuid(userId)) return null;
  const result = await client.query<{ role: "owner" | "leader" | "moderator" | "member" }>(
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return result.rows[0] ?? null;
}

export async function listManageableZones(
  userId: string,
  platformAdmin: boolean,
): Promise<Array<{ id: string; name: string; slug: string; role: string }>> {
  if (platformAdmin) {
    const result = await query<{ id: string; name: string; slug: string; role: string }>(
      `SELECT id, name, slug, 'admin'::text AS role
       FROM zones
       WHERE deleted_at IS NULL AND archived_at IS NULL
       ORDER BY name ASC
       LIMIT 200`,
    );
    return result.rows;
  }
  const result = await query<{ id: string; name: string; slug: string; role: string }>(
    `SELECT z.id, z.name, z.slug, zm.role::text AS role
     FROM zones z
     JOIN zone_members zm ON zm.zone_id = z.id
     WHERE zm.user_id = $1
       AND zm.role IN ('owner', 'leader')
       AND z.deleted_at IS NULL
       AND z.archived_at IS NULL
     ORDER BY z.name ASC
     LIMIT 200`,
    [userId],
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Game catalog
// ---------------------------------------------------------------------------

export async function listGames(activeOnly: boolean): Promise<GameRow[]> {
  const result = await query<GameRow>(
    `SELECT ${GAME_COLUMNS}
     FROM games
     ${activeOnly ? "WHERE active = true" : ""}
     ORDER BY sort_order ASC, name ASC`,
  );
  return result.rows;
}

export async function findGameBySlug(slug: string): Promise<GameRow | null> {
  const result = await query<GameRow>(`SELECT ${GAME_COLUMNS} FROM games WHERE slug = $1`, [
    slug.toLowerCase(),
  ]);
  return result.rows[0] ?? null;
}

export async function findGameById(id: string): Promise<GameRow | null> {
  if (!isUuid(id)) return null;
  const result = await query<GameRow>(`SELECT ${GAME_COLUMNS} FROM games WHERE id = $1`, [id]);
  return result.rows[0] ?? null;
}

export async function insertGame(
  client: PoolClient,
  input: {
    slug: string;
    name: string;
    description: string;
    rules: string;
    gameType: GameType;
    difficulty: GameDifficulty;
    config: Record<string, unknown>;
    active: boolean;
    sortOrder: number;
  },
  actorId: string,
): Promise<GameRow> {
  const result = await client.query<GameRow>(
    `INSERT INTO games
       (slug, name, description, rules, game_type, difficulty, config, active, sort_order, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)
     RETURNING ${GAME_COLUMNS}`,
    [
      input.slug,
      input.name,
      input.description,
      input.rules,
      input.gameType,
      input.difficulty,
      JSON.stringify(input.config ?? {}),
      input.active,
      input.sortOrder,
      actorId,
    ],
  );
  return result.rows[0];
}

export interface GamePatch {
  slug?: string;
  name?: string;
  description?: string;
  rules?: string;
  game_type?: GameType;
  difficulty?: GameDifficulty;
  config?: Record<string, unknown>;
  active?: boolean;
  sort_order?: number;
}

export async function updateGame(
  client: PoolClient,
  id: string,
  patch: GamePatch,
): Promise<GameRow | null> {
  const fields: string[] = [];
  const params: unknown[] = [];
  const push = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };
  if (patch.slug !== undefined) fields.push(`slug = ${push(patch.slug)}`);
  if (patch.name !== undefined) fields.push(`name = ${push(patch.name)}`);
  if (patch.description !== undefined) fields.push(`description = ${push(patch.description)}`);
  if (patch.rules !== undefined) fields.push(`rules = ${push(patch.rules)}`);
  if (patch.game_type !== undefined) fields.push(`game_type = ${push(patch.game_type)}`);
  if (patch.difficulty !== undefined) fields.push(`difficulty = ${push(patch.difficulty)}`);
  if (patch.config !== undefined) {
    fields.push(`config = ${push(JSON.stringify(patch.config))}::jsonb`);
  }
  if (patch.active !== undefined) fields.push(`active = ${push(patch.active)}`);
  if (patch.sort_order !== undefined) fields.push(`sort_order = ${push(patch.sort_order)}`);
  if (fields.length === 0) return findGameById(id);
  fields.push("version = version + 1", "updated_at = now()");
  params.push(id);
  const result = await client.query<GameRow>(
    `UPDATE games SET ${fields.join(", ")} WHERE id = $${params.length} RETURNING ${GAME_COLUMNS}`,
    params,
  );
  return result.rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Game events
// ---------------------------------------------------------------------------

export interface InsertGameEventInput {
  zoneId: string | null;
  gameId: string;
  createdBy: string;
  title: string;
  description: string;
  eligibility: string | null;
  timezone: string;
  startsAt: Date;
  endsAt: Date;
  submissionOpensAt: Date;
  submissionClosesAt: Date;
  attemptLimit: number;
  recognition: string;
  cancellationPolicy: string;
}

export async function insertGameEvent(
  client: PoolClient,
  input: InsertGameEventInput,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO game_events
       (zone_id, game_id, created_by, title, description, eligibility, timezone,
        starts_at, ends_at, submission_opens_at, submission_closes_at, attempt_limit,
        tie_break, recognition, cancellation_policy, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'best_score_earliest', $13, $14, 'published')
     RETURNING id`,
    [
      input.zoneId,
      input.gameId,
      input.createdBy,
      input.title,
      input.description,
      input.eligibility ?? null,
      input.timezone,
      input.startsAt,
      input.endsAt,
      input.submissionOpensAt,
      input.submissionClosesAt,
      input.attemptLimit,
      input.recognition,
      input.cancellationPolicy,
    ],
  );
  return result.rows[0].id;
}

export interface ListEventsParams {
  viewerId: string;
  isAdmin: boolean;
  scope: "upcoming" | "past" | "all";
  zoneId: string | null;
  zoneSlug: string | null;
  gameId: string | null;
  gameSlug: string | null;
  cursor: { startsAt: string; id: string } | null;
  limit: number;
}

export async function listAccessibleEvents(params: ListEventsParams): Promise<GameEventRow[]> {
  const values: unknown[] = [];
  const push = (value: unknown): string => {
    values.push(value);
    return `$${values.length}`;
  };
  const viewerParam = push(params.viewerId);
  const adminParam = push(params.isAdmin);
  const conditions: string[] = [
    "ge.status = 'published'",
    `(
      ge.zone_id IS NULL
      OR ${adminParam}::boolean
      OR (
        z.deleted_at IS NULL
        AND (
          z.visibility IN ('public', 'unlisted')
          OR EXISTS (
            SELECT 1 FROM zone_members zm
            WHERE zm.zone_id = ge.zone_id AND zm.user_id = ${viewerParam}
          )
        )
      )
    )`,
  ];
  if (params.zoneId) conditions.push(`ge.zone_id = ${push(params.zoneId)}`);
  if (params.zoneSlug) conditions.push(`z.slug = ${push(params.zoneSlug)}`);
  if (params.gameId) conditions.push(`ge.game_id = ${push(params.gameId)}`);
  if (params.gameSlug) conditions.push(`g.slug = ${push(params.gameSlug)}`);

  if (params.scope === "upcoming") {
    conditions.push("ge.ends_at >= now()");
    if (params.cursor) {
      conditions.push(
        `(ge.starts_at, ge.id) > (${push(params.cursor.startsAt)}::timestamptz, ${push(params.cursor.id)}::uuid)`,
      );
    }
  } else if (params.scope === "past") {
    conditions.push("ge.ends_at < now()");
    if (params.cursor) {
      conditions.push(
        `(ge.starts_at, ge.id) < (${push(params.cursor.startsAt)}::timestamptz, ${push(params.cursor.id)}::uuid)`,
      );
    }
  } else if (params.cursor) {
    conditions.push(
      `(ge.starts_at, ge.id) < (${push(params.cursor.startsAt)}::timestamptz, ${push(params.cursor.id)}::uuid)`,
    );
  }

  const order =
    params.scope === "upcoming"
      ? "ORDER BY ge.starts_at ASC, ge.id ASC"
      : "ORDER BY ge.starts_at DESC, ge.id DESC";
  const limitParam = push(params.limit);
  const result = await query<GameEventRow>(
    `${EVENT_SELECT}
     WHERE ${conditions.join(" AND ")}
     ${order}
     LIMIT ${limitParam}`,
    values,
  );
  return result.rows;
}

export async function findEventRowById(id: string): Promise<GameEventRow | null> {
  if (!isUuid(id)) return null;
  const result = await query<GameEventRow>(`${EVENT_SELECT} WHERE ge.id = $1`, [id]);
  return result.rows[0] ?? null;
}

const EVENT_CORE_SELECT = `
SELECT
  ge.id, ge.zone_id, ge.game_id, g.slug AS game_slug, g.name AS game_name,
  g.game_type, g.config AS game_config, g.active AS game_active, g.version AS game_version,
  ge.created_by, ge.title, ge.timezone, ge.starts_at, ge.ends_at,
  ge.submission_opens_at, ge.submission_closes_at, ge.attempt_limit,
  ge.status, ge.cancelled_at, ge.cancelled_reason
FROM game_events ge
JOIN games g ON g.id = ge.game_id
`;

export async function findEventCoreById(id: string): Promise<EventCoreRow | null> {
  if (!isUuid(id)) return null;
  const result = await query<EventCoreRow>(`${EVENT_CORE_SELECT} WHERE ge.id = $1`, [id]);
  return result.rows[0] ?? null;
}

export async function findEventCoreForUpdate(
  client: PoolClient,
  id: string,
): Promise<EventCoreRow | null> {
  if (!isUuid(id)) return null;
  const result = await client.query<EventCoreRow>(
    `${EVENT_CORE_SELECT} WHERE ge.id = $1 FOR UPDATE OF ge`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function findEventCoreForShare(
  client: PoolClient,
  id: string,
): Promise<EventCoreRow | null> {
  if (!isUuid(id)) return null;
  const result = await client.query<EventCoreRow>(
    `${EVENT_CORE_SELECT} WHERE ge.id = $1 FOR SHARE OF ge`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function cancelEventRow(
  client: PoolClient,
  id: string,
  reason: string,
): Promise<void> {
  await client.query(
    `UPDATE game_events
     SET status = 'cancelled', cancelled_at = now(), cancelled_reason = $2, updated_at = now()
     WHERE id = $1`,
    [id, reason],
  );
}

export async function listEventStandings(eventId: string): Promise<StandingRow[]> {
  if (!isUuid(eventId)) return [];
  const result = await query<StandingRow>(
    `SELECT
       gs.id, gs.user_id, u.username, u.display_name, u.image,
       gs.best_score, gs.attempts_used, gs.first_submitted_at, gs.last_submitted_at,
       gs.updated_at,
       (SELECT COUNT(*)::int FROM game_score_adjustments a WHERE a.game_score_id = gs.id) AS adjustment_count
     FROM game_scores gs
     JOIN users u ON u.id = gs.user_id
     WHERE gs.game_event_id = $1
     ORDER BY gs.best_score DESC, gs.first_submitted_at ASC NULLS LAST, gs.user_id ASC`,
    [eventId],
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function insertZoneMemberEventNotifications(
  client: PoolClient,
  input: {
    zoneId: string;
    excludeUserId: string | null;
    title: string;
    body: string;
    linkPath: string;
    data: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO notifications (user_id, type, title, body, link_path, data)
     SELECT zm.user_id, 'game_event', $2, $3, $4, $5::jsonb
     FROM zone_members zm
     WHERE zm.zone_id = $1
       AND ($6::uuid IS NULL OR zm.user_id <> $6::uuid)`,
    [
      input.zoneId,
      input.title,
      input.body,
      input.linkPath,
      JSON.stringify(input.data ?? {}),
      input.excludeUserId,
    ],
  );
}

export async function insertParticipantEventNotifications(
  client: PoolClient,
  input: {
    eventId: string;
    excludeUserId: string | null;
    title: string;
    body: string;
    linkPath: string;
    data: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO notifications (user_id, type, title, body, link_path, data)
     SELECT DISTINCT p.user_id, 'game_event', $2, $3, $4, $5::jsonb
     FROM (
       SELECT user_id FROM game_sessions WHERE game_event_id = $1
       UNION
       SELECT user_id FROM game_scores WHERE game_event_id = $1
     ) p
     WHERE ($6::uuid IS NULL OR p.user_id <> $6::uuid)`,
    [
      input.eventId,
      input.title,
      input.body,
      input.linkPath,
      JSON.stringify(input.data ?? {}),
      input.excludeUserId,
    ],
  );
}

export async function insertGameEventReminderNotifications(
  client: PoolClient,
  now: Date,
): Promise<number> {
  const result = await client.query(
    `WITH targets AS (
       SELECT zm.user_id, e.id, e.game_id, e.zone_id, e.title, e.created_by
       FROM game_events e
       JOIN zone_members zm ON zm.zone_id = e.zone_id
       WHERE e.status = 'published'
         AND e.starts_at > $1::timestamptz
         AND e.starts_at <= $1::timestamptz + interval '24 hours'
       UNION
       SELECT p.user_id, e.id, e.game_id, e.zone_id, e.title, e.created_by
       FROM game_events e
       JOIN (
         SELECT game_event_id, user_id FROM game_sessions
         UNION
         SELECT game_event_id, user_id FROM game_scores
       ) p ON p.game_event_id = e.id
       WHERE e.status = 'published'
         AND e.starts_at > $1::timestamptz
         AND e.starts_at <= $1::timestamptz + interval '24 hours'
     )
     INSERT INTO notifications (user_id, type, title, body, link_path, data)
     SELECT DISTINCT ON (t.user_id, t.id)
       t.user_id,
       'game_event',
       left('Reminder: ' || t.title, 160),
       left('A quest game event you can join starts within 24 hours. Review the rules and be ready to play.', 2000),
       '/games/events/' || t.id::text,
       jsonb_build_object('eventId', t.id, 'gameId', t.game_id, 'zoneId', t.zone_id, 'kind', 'reminder')
     FROM targets t
     WHERE (t.created_by IS NULL OR t.user_id <> t.created_by)
       AND NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.user_id = t.user_id
           AND n.type = 'game_event'
           AND n.data->>'kind' = 'reminder'
           AND n.data->>'eventId' = t.id::text
       )
     RETURNING id`,
    [now],
  );
  return result.rowCount ?? 0;
}

export async function insertGameEventResultNotifications(
  client: PoolClient,
  now: Date,
): Promise<number> {
  const result = await client.query(
    `WITH participants AS (
       SELECT game_event_id, user_id FROM game_scores
       UNION
       SELECT game_event_id, user_id FROM game_sessions
     )
     INSERT INTO notifications (user_id, type, title, body, link_path, data)
     SELECT DISTINCT
       p.user_id,
       'game_event',
       left('Results are in: ' || e.title, 160),
       left('The quest game event has ended. Open it to review the final standings and verified scores.', 2000),
       '/games/events/' || e.id::text,
       jsonb_build_object('eventId', e.id, 'gameId', e.game_id, 'zoneId', e.zone_id, 'kind', 'result')
     FROM game_events e
     JOIN participants p ON p.game_event_id = e.id
     WHERE e.status = 'published'
       AND e.ends_at <= $1::timestamptz
       AND e.ends_at > $1::timestamptz - interval '7 days'
       AND NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.user_id = p.user_id
           AND n.type = 'game_event'
           AND n.data->>'kind' = 'result'
           AND n.data->>'eventId' = e.id::text
       )
     RETURNING id`,
    [now],
  );
  return result.rowCount ?? 0;
}

// ---------------------------------------------------------------------------
// Sessions and scores
// ---------------------------------------------------------------------------

export async function lockUserEventAttempts(
  client: PoolClient,
  eventId: string,
  userId: string,
): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [eventId, userId]);
}

export interface UserSessionSummary {
  total: number;
  submitted: number;
  inProgress: number;
}

export async function getUserSessionSummary(
  eventId: string,
  userId: string,
): Promise<UserSessionSummary> {
  if (!isUuid(eventId) || !isUuid(userId)) return { total: 0, submitted: 0, inProgress: 0 };
  const result = await query<{ total: number; submitted: number; in_progress: number }>(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'submitted')::int AS submitted,
       COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress
     FROM game_sessions
     WHERE game_event_id = $1 AND user_id = $2`,
    [eventId, userId],
  );
  const row = result.rows[0];
  return {
    total: row?.total ?? 0,
    submitted: row?.submitted ?? 0,
    inProgress: row?.in_progress ?? 0,
  };
}

export async function expireSessionIfStale(sessionId: string): Promise<void> {
  if (!isUuid(sessionId)) return;
  await query(
    `UPDATE game_sessions
     SET status = 'expired', updated_at = now()
     WHERE id = $1 AND status = 'in_progress' AND expires_at <= now()`,
    [sessionId],
  );
}

export async function expireStaleSessions(
  client: PoolClient,
  eventId: string,
  userId: string,
): Promise<void> {
  await client.query(
    `UPDATE game_sessions
     SET status = 'expired', updated_at = now()
     WHERE game_event_id = $1 AND user_id = $2
       AND status = 'in_progress' AND expires_at <= now()`,
    [eventId, userId],
  );
}

export async function countSessionsForUser(
  client: PoolClient,
  eventId: string,
  userId: string,
): Promise<number> {
  const result = await client.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
     FROM game_sessions
     WHERE game_event_id = $1 AND user_id = $2`,
    [eventId, userId],
  );
  return result.rows[0]?.count ?? 0;
}

export async function insertSession(
  client: PoolClient,
  input: {
    eventId: string;
    userId: string;
    gameId: string;
    attemptNumber: number;
    seed: string;
    tokenHash: string;
    expiresAt: Date;
  },
): Promise<SessionRow> {
  const result = await client.query<SessionRow>(
    `INSERT INTO game_sessions
       (game_event_id, user_id, game_id, attempt_number, seed, attempt_token_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${SESSION_COLUMNS}`,
    [
      input.eventId,
      input.userId,
      input.gameId,
      input.attemptNumber,
      input.seed,
      input.tokenHash,
      input.expiresAt,
    ],
  );
  return result.rows[0];
}

export async function findSessionById(id: string): Promise<SessionRow | null> {
  if (!isUuid(id)) return null;
  const result = await query<SessionRow>(
    `SELECT ${SESSION_COLUMNS} FROM game_sessions WHERE id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function lockSessionForUpdate(
  client: PoolClient,
  id: string,
): Promise<SessionRow | null> {
  if (!isUuid(id)) return null;
  const result = await client.query<SessionRow>(
    `SELECT ${SESSION_COLUMNS} FROM game_sessions WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function findSessionByIdempotencyKey(
  client: PoolClient,
  key: string,
): Promise<SessionRow | null> {
  const result = await client.query<SessionRow>(
    `SELECT ${SESSION_COLUMNS} FROM game_sessions WHERE idempotency_key = $1`,
    [key],
  );
  return result.rows[0] ?? null;
}

export async function markSessionStatus(
  client: PoolClient,
  id: string,
  status: "expired" | "flagged" | "abandoned",
): Promise<void> {
  await client.query("UPDATE game_sessions SET status = $2, updated_at = now() WHERE id = $1", [
    id,
    status,
  ]);
}

export async function markSessionSubmitted(
  client: PoolClient,
  id: string,
  input: {
    score: number;
    moveLog: unknown[];
    durationMs: number;
    idempotencyKey: string;
    submittedAt: Date;
  },
): Promise<void> {
  await client.query(
    `UPDATE game_sessions
     SET status = 'submitted', score = $2, move_log = $3::jsonb, duration_ms = $4,
         submitted_at = $5, idempotency_key = $6, updated_at = now()
     WHERE id = $1`,
    [
      id,
      input.score,
      JSON.stringify(input.moveLog),
      input.durationMs,
      input.submittedAt,
      input.idempotencyKey,
    ],
  );
}

const SCORE_COLUMNS = `
  id, game_event_id, user_id, game_id, best_score, best_session_id,
  attempts_used, first_submitted_at, last_submitted_at, updated_at
`;

export async function findScoreByEventUser(
  eventId: string,
  userId: string,
): Promise<ScoreRow | null> {
  if (!isUuid(eventId) || !isUuid(userId)) return null;
  const result = await query<ScoreRow>(
    `SELECT ${SCORE_COLUMNS} FROM game_scores WHERE game_event_id = $1 AND user_id = $2`,
    [eventId, userId],
  );
  return result.rows[0] ?? null;
}

export async function findScoreByEventUserWithClient(
  client: PoolClient,
  eventId: string,
  userId: string,
  lock = false,
): Promise<ScoreRow | null> {
  if (!isUuid(eventId) || !isUuid(userId)) return null;
  const result = await client.query<ScoreRow>(
    `SELECT ${SCORE_COLUMNS}
     FROM game_scores
     WHERE game_event_id = $1 AND user_id = $2
     ${lock ? "FOR UPDATE" : ""}`,
    [eventId, userId],
  );
  return result.rows[0] ?? null;
}

export async function upsertScore(
  client: PoolClient,
  input: {
    eventId: string;
    userId: string;
    gameId: string;
    sessionId: string;
    score: number;
    submittedAt: Date;
  },
): Promise<ScoreRow> {
  const result = await client.query<ScoreRow>(
    `INSERT INTO game_scores
       (game_event_id, user_id, game_id, best_score, best_session_id, attempts_used,
        first_submitted_at, last_submitted_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, 1, $6, $6, now())
     ON CONFLICT (game_event_id, user_id) DO UPDATE SET
       attempts_used = game_scores.attempts_used + 1,
       last_submitted_at = $6,
       best_session_id = CASE
         WHEN $4 > game_scores.best_score THEN $5
         ELSE game_scores.best_session_id
       END,
       best_score = GREATEST(game_scores.best_score, $4),
       first_submitted_at = COALESCE(game_scores.first_submitted_at, $6),
       updated_at = now()
     RETURNING id, game_event_id, user_id, game_id, best_score, best_session_id,
               attempts_used, first_submitted_at, last_submitted_at, updated_at`,
    [input.eventId, input.userId, input.gameId, input.score, input.sessionId, input.submittedAt],
  );
  return result.rows[0];
}

export async function rankForScore(
  client: PoolClient,
  input: {
    eventId: string;
    score: number;
    firstSubmittedAt: Date | string;
    userId: string;
  },
): Promise<number> {
  const result = await client.query<{ rank: number }>(
    `SELECT COUNT(*)::int + 1 AS rank
     FROM game_scores
     WHERE game_event_id = $1
       AND (
         best_score > $2
         OR (best_score = $2 AND first_submitted_at < $3)
         OR (best_score = $2 AND first_submitted_at = $3 AND user_id < $4)
       )`,
    [input.eventId, input.score, input.firstSubmittedAt, input.userId],
  );
  return result.rows[0]?.rank ?? 1;
}

export async function lockScoreForEvent(
  client: PoolClient,
  scoreId: string,
  eventId: string,
): Promise<ScoreRow | null> {
  if (!isUuid(scoreId) || !isUuid(eventId)) return null;
  const result = await client.query<ScoreRow>(
    `SELECT id, game_event_id, user_id, game_id, best_score, best_session_id,
            attempts_used, first_submitted_at, last_submitted_at, updated_at
     FROM game_scores
     WHERE id = $1 AND game_event_id = $2
     FOR UPDATE`,
    [scoreId, eventId],
  );
  return result.rows[0] ?? null;
}

export async function updateScoreValue(
  client: PoolClient,
  scoreId: string,
  newScore: number,
): Promise<void> {
  await client.query("UPDATE game_scores SET best_score = $2, updated_at = now() WHERE id = $1", [
    scoreId,
    newScore,
  ]);
}

export async function insertScoreAdjustment(
  client: PoolClient,
  input: {
    scoreId: string;
    actorId: string;
    previousScore: number;
    newScore: number;
    reason: string;
  },
): Promise<GameScoreAdjustmentRow> {
  const result = await client.query<GameScoreAdjustmentRow>(
    `INSERT INTO game_score_adjustments
       (game_score_id, actor_id, previous_score, new_score, reason)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, game_score_id, actor_id, previous_score, new_score, reason, created_at`,
    [input.scoreId, input.actorId, input.previousScore, input.newScore, input.reason],
  );
  return result.rows[0];
}

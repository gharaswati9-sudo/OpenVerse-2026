import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import { isUuid } from "./shared";
import type { GameEventRow, EventCoreRow, StandingRow } from "./types";
import { EVENT_SELECT } from "./sql";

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
  // Unlisted events are reachable by direct link only for nonmembers.
  const conditions: string[] = [
    "ge.status = 'published'",
    `(
      ge.zone_id IS NULL
      OR ${adminParam}::boolean
      OR (
        z.deleted_at IS NULL
        AND (
          z.visibility = 'public'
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
     ORDER BY gs.best_score DESC, gs.first_submitted_at ASC NULLS LAST, gs.user_id ASC LIMIT 100`,
    [eventId],
  );
  return result.rows;
}

export async function ensureDailyEvent(id: string, gameId: string, day: string) {
  await query(
    `INSERT INTO game_events
 (id,game_id,title,description,timezone,starts_at,ends_at,submission_opens_at,submission_closes_at,attempt_limit,recognition,cancellation_policy)
 SELECT $1,g.id, left(g.name,80)||' daily '||$3::text,
 'Play up to 20 ranked rounds. Your highest verified score counts. Resets at midnight UTC.',
 'UTC', t.start_at, t.start_at + interval '24 hours', t.start_at, t.start_at + interval '24 hours',20,
 'Daily leaderboard position','Cancelled if the game is unavailable.'
 FROM games g CROSS JOIN (SELECT $3::text::date::timestamp AT TIME ZONE 'UTC' AS start_at) t
 WHERE g.id=$2 AND g.active
 ON CONFLICT (id) DO NOTHING`,
    [id, gameId, day],
  );
}

export async function listDailyBests(userId: string, ids: string[]) {
  if (!ids.length) return [];
  const result = await query<{ game_id: string; id: string; best_score: number | null }>(
    `
 SELECT ge.id,ge.game_id,gs.best_score FROM game_events ge
 LEFT JOIN game_scores gs ON gs.game_event_id=ge.id AND gs.user_id=$1
 WHERE ge.id=ANY($2::uuid[]) AND ge.zone_id IS NULL AND ge.status='published'`,
    [userId, ids],
  );
  return result.rows;
}

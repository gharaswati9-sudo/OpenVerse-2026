import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import { isUuid } from "./shared";
import type { SessionRow } from "./types";
import { SESSION_COLUMNS } from "./sql";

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
       COUNT(*) FILTER (WHERE status = 'in_progress' AND expires_at > now())::int AS in_progress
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

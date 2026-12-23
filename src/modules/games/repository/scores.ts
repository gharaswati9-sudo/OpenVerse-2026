import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import { isUuid } from "./shared";
import type { ScoreRow, GameScoreAdjustmentRow } from "./types";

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

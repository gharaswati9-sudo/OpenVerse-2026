import "server-only";
import { withTransaction } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import { enqueueOutbox, isUniqueViolation, writeAudit } from "@/modules/shared/events";
import { replayGame } from "@/modules/games/engines";
import * as repository from "@/modules/games/repository";
import type { EventCoreRow } from "@/modules/games/repository";
import { adjustScoreSchema, submitScoreSchema } from "@/modules/games/schema";
import type { AdjustScoreResult, SubmitScoreResult } from "@/modules/games/types";
import {
  SESSION_TOKEN_PATTERN,
  invalidInput,
  requirePlatformAdmin,
  enforceRateLimit,
  tokenMatches,
  toIso,
} from "./shared";

async function buildSubmitResult(
  client: Parameters<typeof repository.findScoreByEventUserWithClient>[0],
  event: EventCoreRow,
  userId: string,
  sessionId: string,
  sessionScore: number,
  isNewBest: boolean,
): Promise<SubmitScoreResult> {
  const scoreRow = await repository.findScoreByEventUserWithClient(client, event.id, userId);
  if (!scoreRow) {
    throw new AppError("SCORE_MISSING", "The score record could not be loaded.", 500);
  }
  const total = await repository.countSessionsForUser(client, event.id, userId);
  const rank = await repository.rankForScore(client, {
    eventId: event.id,
    score: scoreRow.best_score,
    firstSubmittedAt: scoreRow.first_submitted_at ?? new Date(),
    userId,
  });
  return {
    sessionId,
    eventId: event.id,
    sessionStatus: "submitted",
    score: sessionScore,
    bestScore: scoreRow.best_score,
    rank,
    attemptsUsed: scoreRow.attempts_used,
    attemptsRemaining: Math.max(0, event.attempt_limit - total),
    isNewBest,
  };
}

type SubmitTxOutcome = { ok: true; result: SubmitScoreResult } | { ok: false; error: AppError };

export async function submitScore(
  userId: string,
  sessionId: string,
  raw: unknown,
  headerIdempotencyKey?: string | null,
): Promise<SubmitScoreResult> {
  if (!repository.isUuid(sessionId)) throw new NotFoundError("Game session not found.");
  const parsed = submitScoreSchema.safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error);
  const body = parsed.data;

  let idempotencyKey = body.idempotencyKey ?? null;
  if (!idempotencyKey && headerIdempotencyKey) {
    const headerKey = headerIdempotencyKey.trim();
    if (headerKey.length > 0) {
      if (headerKey.length < 8 || headerKey.length > 128) {
        throw new AppError("INVALID_INPUT", "The idempotency key is invalid.", 422, {
          idempotencyKey: ["Idempotency keys must be 8–128 characters."],
        });
      }
      idempotencyKey = headerKey;
    }
  }
  if (!idempotencyKey) idempotencyKey = `session:${sessionId}`;

  await enforceRateLimit("gameScoreSubmit", `gameScoreSubmit:${userId}`);

  const token = body.token.trim().toLowerCase();
  if (!SESSION_TOKEN_PATTERN.test(token)) {
    throw new AppError("INVALID_SESSION_TOKEN", "The session token is invalid.", 403);
  }

  let outcome: SubmitTxOutcome;
  try {
    outcome = await withTransaction(async (client) => {
      const session = await repository.lockSessionForUpdate(client, sessionId);
      if (!session || session.user_id !== userId) {
        throw new NotFoundError("Game session not found.");
      }
      if (!tokenMatches(token, session.attempt_token_hash)) {
        throw new AppError("INVALID_SESSION_TOKEN", "The session token is invalid.", 403);
      }

      const event = await repository.findEventCoreForShare(client, session.game_event_id);
      if (!event) throw new NotFoundError("Game event not found.");

      if (session.status === "submitted") {
        if (session.idempotency_key === idempotencyKey) {
          const result = await buildSubmitResult(
            client,
            event,
            userId,
            session.id,
            session.score ?? 0,
            false,
          );
          return { ok: true, result };
        }
        throw new AppError("ALREADY_SUBMITTED", "This attempt has already been submitted.", 409);
      }
      if (session.status === "flagged") {
        throw new AppError(
          "SESSION_FLAGGED",
          "This attempt was invalidated and cannot be submitted.",
          409,
        );
      }
      if (session.status === "expired") {
        throw new AppError("SESSION_EXPIRED", "This attempt has expired.", 409);
      }
      if (session.status !== "in_progress") {
        throw new AppError("SESSION_CLOSED", "This attempt can no longer be submitted.", 409);
      }

      if (event.status === "cancelled") {
        throw new AppError("EVENT_CANCELLED", "This game event has been cancelled.", 409);
      }
      if (event.status !== "published") {
        throw new AppError("EVENT_NOT_OPEN", "This game event is not open.", 409);
      }
      if (!event.game_active) {
        throw new AppError("GAME_INACTIVE", "This game is not currently active.", 409);
      }

      const now = new Date();
      if (now.getTime() < new Date(event.submission_opens_at).getTime()) {
        throw new AppError("SUBMISSION_NOT_OPEN", "Score submissions are not open yet.", 409);
      }
      if (now.getTime() > new Date(event.submission_closes_at).getTime()) {
        await repository.markSessionStatus(client, session.id, "expired");
        return {
          ok: false,
          error: new AppError("EVENT_CLOSED", "Submissions for this event have closed.", 409),
        };
      }
      if (now.getTime() > new Date(event.ends_at).getTime()) {
        await repository.markSessionStatus(client, session.id, "expired");
        return {
          ok: false,
          error: new AppError("EVENT_ENDED", "This game event has ended.", 409),
        };
      }
      if (now.getTime() > new Date(session.expires_at).getTime()) {
        await repository.markSessionStatus(client, session.id, "expired");
        return {
          ok: false,
          error: new AppError("SESSION_EXPIRED", "This attempt has expired.", 409),
        };
      }

      const existingKey = await repository.findSessionByIdempotencyKey(client, idempotencyKey);
      if (existingKey && existingKey.id !== session.id) {
        if (
          existingKey.user_id === userId &&
          existingKey.game_event_id === event.id &&
          existingKey.status === "submitted"
        ) {
          const result = await buildSubmitResult(
            client,
            event,
            userId,
            existingKey.id,
            existingKey.score ?? 0,
            false,
          );
          return { ok: true, result };
        }
        throw new AppError(
          "IDEMPOTENCY_CONFLICT",
          "That idempotency key is already used by another submission.",
          409,
        );
      }

      const replay = replayGame(event.game_type, event.game_config, session.seed, body.moves);
      if (!replay.valid) {
        await repository.markSessionStatus(client, session.id, "flagged");
        return {
          ok: false,
          error: new AppError(
            "SCORE_INVALID",
            "This run could not be verified. The attempt has been invalidated.",
            422,
            { moves: [replay.error ?? "Invalid move log."] },
          ),
        };
      }
      if (!replay.completed) {
        throw new AppError("RUN_INCOMPLETE", "Finish the game before submitting your score.", 422);
      }
      if (!Number.isFinite(replay.score) || replay.score < 0 || replay.score > replay.maxScore) {
        await repository.markSessionStatus(client, session.id, "flagged");
        return {
          ok: false,
          error: new AppError(
            "SCORE_INVALID",
            "The submitted score is outside the allowed range. The attempt has been invalidated.",
            422,
          ),
        };
      }

      await repository.markSessionSubmitted(client, session.id, {
        score: replay.score,
        moveLog: body.moves,
        durationMs: body.durationMs,
        idempotencyKey,
        submittedAt: now,
      });

      const scoreRow = await repository.upsertScore(client, {
        eventId: event.id,
        userId,
        gameId: event.game_id,
        score: replay.score,
        sessionId: session.id,
        submittedAt: now,
      });

      const isNewBest =
        scoreRow.best_session_id === session.id && scoreRow.best_score === replay.score;

      const result = await buildSubmitResult(
        client,
        event,
        userId,
        session.id,
        replay.score,
        isNewBest,
      );

      await enqueueOutbox(client, "game.score.verified", {
        eventId: event.id,
        gameId: event.game_id,
        userId,
        sessionId: session.id,
        score: replay.score,
        bestScore: scoreRow.best_score,
        isNewBest,
      });

      return { ok: true, result };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        "IDEMPOTENCY_CONFLICT",
        "This submission key was already used. Retry to fetch the saved result.",
        409,
      );
    }
    throw error;
  }

  if (!outcome.ok) throw outcome.error;
  return outcome.result;
}

export async function adjustScore(
  userId: string,
  eventId: string,
  scoreId: string,
  raw: unknown,
): Promise<AdjustScoreResult> {
  await requirePlatformAdmin(userId);
  if (!repository.isUuid(eventId)) throw new NotFoundError("Game event not found.");
  if (!repository.isUuid(scoreId)) throw new NotFoundError("Score not found.");
  const parsed = adjustScoreSchema.safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;

  await enforceRateLimit("adminConfig", `adminConfig:${userId}`);

  return withTransaction(async (client) => {
    const score = await repository.lockScoreForEvent(client, scoreId, eventId);
    if (!score) throw new NotFoundError("Score not found.");
    if (score.best_score === input.newScore) {
      throw new AppError(
        "SCORE_UNCHANGED",
        "The new score must differ from the current score.",
        409,
      );
    }
    await repository.updateScoreValue(client, scoreId, input.newScore);
    const adjustment = await repository.insertScoreAdjustment(client, {
      scoreId,
      actorId: userId,
      previousScore: score.best_score,
      newScore: input.newScore,
      reason: input.reason,
    });
    await writeAudit(client, {
      actorUserId: userId,
      action: "game_score.adjusted",
      entityType: "game_score",
      entityId: scoreId,
      metadata: {
        eventId,
        userId: score.user_id,
        previousScore: score.best_score,
        newScore: input.newScore,
        reason: input.reason,
      },
    });
    return {
      scoreId,
      eventId,
      userId: score.user_id,
      previousScore: score.best_score,
      newScore: input.newScore,
      reason: input.reason,
      adjustedAt: toIso(adjustment.created_at),
    };
  });
}

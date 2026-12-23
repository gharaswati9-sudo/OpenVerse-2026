import "server-only";
import { randomBytes } from "node:crypto";
import { withTransaction } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import * as repository from "@/modules/games/repository";
import type { CreatedGameSession, ResumeSessionView } from "@/modules/games/types";
import {
  SESSION_TTL_MS,
  SESSION_TOKEN_PATTERN,
  getPlatformRole,
  enforceRateLimit,
  hashToken,
  tokenMatches,
} from "./shared";
import { mapCreatedSession, mapResumeSession } from "./mappers";
import { getConfigErrors } from "./config";

export async function createGameSession(
  userId: string,
  eventId: string,
): Promise<CreatedGameSession> {
  if (!repository.isUuid(eventId)) throw new NotFoundError("Game event not found.");
  await enforceRateLimit("gameSessionCreate", `gameSessionCreate:${userId}`);

  const platformRole = await getPlatformRole(userId);
  const profile = await repository.findUserGameProfile(userId);
  if (!profile || profile.deleted_at) throw new NotFoundError("User not found.");
  if (!profile.onboarded_at) {
    throw new AppError("ONBOARDING_REQUIRED", "Finish onboarding before playing quest games.", 403);
  }
  if (!profile.age_confirmed_at) {
    throw new AppError(
      "AGE_REQUIRED",
      "Confirm you are 18 or older before playing quest games.",
      403,
    );
  }

  const result = await withTransaction(async (client) => {
    const event = await repository.findEventCoreForShare(client, eventId);
    if (!event) throw new NotFoundError("Game event not found.");

    if (event.zone_id) {
      const membership = await repository.getZoneMembershipWithClient(
        client,
        event.zone_id,
        userId,
      );
      if (!membership && platformRole !== "admin") {
        throw new AppError("NOT_ZONE_MEMBER", "Join this Zone to play its game events.", 403);
      }
    }

    if (event.status === "cancelled") {
      throw new AppError("EVENT_CANCELLED", "This game event has been cancelled.", 409);
    }
    if (event.status !== "published") {
      throw new AppError("EVENT_NOT_OPEN", "This game event is not open for play.", 409);
    }
    if (!event.game_active) {
      throw new AppError("GAME_INACTIVE", "This game is not currently active.", 409);
    }

    const now = new Date();
    if (now.getTime() < new Date(event.starts_at).getTime()) {
      throw new AppError("EVENT_NOT_STARTED", "This game event has not started yet.", 409);
    }
    if (now.getTime() > new Date(event.ends_at).getTime()) {
      throw new AppError("EVENT_ENDED", "This game event has ended.", 409);
    }
    if (now.getTime() >= new Date(event.submission_closes_at).getTime()) {
      throw new AppError("SUBMISSION_CLOSED", "Submissions for this event have closed.", 409);
    }

    await repository.lockUserEventAttempts(client, event.id, userId);
    await repository.expireStaleSessions(client, event.id, userId);
    const used = await repository.countSessionsForUser(client, event.id, userId);
    if (used >= event.attempt_limit) {
      throw new AppError(
        "ATTEMPT_LIMIT_REACHED",
        `You have used all ${event.attempt_limit} attempts for this event.`,
        409,
      );
    }

    if (getConfigErrors(event.game_type, event.game_config)) {
      throw new AppError("GAME_CONFIG_INVALID", "This game's configuration is invalid.", 409);
    }

    const expiresAt = new Date(
      Math.min(
        now.getTime() + SESSION_TTL_MS,
        new Date(event.submission_closes_at).getTime(),
        new Date(event.ends_at).getTime(),
      ),
    );
    if (expiresAt.getTime() <= now.getTime()) {
      throw new AppError("SUBMISSION_CLOSED", "Submissions for this event have closed.", 409);
    }

    const seed = randomBytes(16).toString("hex");
    const token = randomBytes(32).toString("hex");
    const attemptNumber = used + 1;

    const session = await repository.insertSession(client, {
      eventId: event.id,
      userId,
      gameId: event.game_id,
      attemptNumber,
      seed,
      tokenHash: hashToken(token),
      expiresAt,
    });

    return { session, event, token };
  });

  return mapCreatedSession(result.session, result.event, result.token);
}

export async function getGameSession(
  userId: string,
  sessionId: string,
  rawToken: string,
): Promise<ResumeSessionView> {
  if (!repository.isUuid(sessionId)) throw new NotFoundError("Game session not found.");
  const token = rawToken.trim().toLowerCase();
  if (!SESSION_TOKEN_PATTERN.test(token)) {
    throw new AppError("INVALID_SESSION_TOKEN", "The session token is invalid.", 403);
  }

  const session = await repository.findSessionById(sessionId);
  if (!session || session.user_id !== userId) {
    throw new NotFoundError("Game session not found.");
  }
  if (!tokenMatches(token, session.attempt_token_hash)) {
    throw new AppError("INVALID_SESSION_TOKEN", "The session token is invalid.", 403);
  }

  if (session.status === "in_progress" && new Date(session.expires_at).getTime() <= Date.now()) {
    await repository.expireSessionIfStale(session.id);
    session.status = "expired";
  }

  const event = await repository.findEventCoreById(session.game_event_id);
  if (!event) throw new NotFoundError("Game event not found.");
  return mapResumeSession(session, event);
}

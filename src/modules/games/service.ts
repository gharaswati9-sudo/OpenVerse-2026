import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { withTransaction } from "@/lib/db";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { decodeCursor, encodeCursor, cursorIsoDate, cursorUuid } from "@/lib/cursor";
import { zonedWallTimeToUtc } from "@/lib/time";
import { enqueueOutbox, isUniqueViolation, writeAudit } from "@/modules/shared/events";
import { screenContentFields } from "@/modules/safety/content-policy";
import { replayGame, validateGameConfig, type GameType } from "@/modules/games/engines";
import * as repository from "@/modules/games/repository";
import type {
  EventCoreRow,
  GameEventRow,
  GamePatch,
  GameRow,
  SessionRow,
} from "@/modules/games/repository";
import {
  canCreateEventInZone,
  canManageEvent,
  canViewEvent,
  type ZoneRole,
} from "@/modules/games/policy";
import {
  adjustScoreSchema,
  cancelGameEventSchema,
  createGameAdminSchema,
  createGameEventSchema,
  gameEventListQuerySchema,
  submitScoreSchema,
  updateGameAdminSchema,
} from "@/modules/games/schema";
import type {
  AdjustScoreResult,
  CreatedGameSession,
  GameEventDetail,
  GameEventSummary,
  GameSessionInfo,
  GameStandingView,
  GameSummary,
  ManagedZoneOption,
  ResumeSessionView,
  SubmitScoreResult,
} from "@/modules/games/types";

const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const SESSION_TOKEN_PATTERN = /^[0-9a-f]{64}$/i;

type PlatformRole = "member" | "moderator" | "admin";

function flattenZod(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const [key, messages] of Object.entries(error.flatten().fieldErrors)) {
    if (messages && messages.length > 0) fieldErrors[key] = messages;
  }
  return fieldErrors;
}

function invalidInput(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): AppError {
  return new AppError(
    "INVALID_INPUT",
    "Please check the highlighted fields.",
    422,
    flattenZod(error),
  );
}

function mapPlatformRole(role: string | null): PlatformRole {
  if (role === "admin") return "admin";
  if (role === "moderator") return "moderator";
  return "member";
}

function isPlatformAdmin(role: string | null): boolean {
  return role === "admin";
}

async function getPlatformRole(userId: string): Promise<PlatformRole> {
  return mapPlatformRole(await repository.getPlatformRole(userId));
}

async function requirePlatformAdmin(userId: string): Promise<void> {
  if (!isPlatformAdmin(await repository.getPlatformRole(userId))) {
    throw new AppError("FORBIDDEN", "Platform admin access is required.", 403);
  }
}

async function enforceRateLimit(
  policy: keyof typeof RATE_LIMIT_POLICIES,
  key: string,
): Promise<void> {
  const config = RATE_LIMIT_POLICIES[policy];
  const result = await consumeRateLimit(key, config.limit, config.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function tokenMatches(token: string, storedHash: string): boolean {
  if (!SESSION_TOKEN_PATTERN.test(token)) return false;
  const actual = Buffer.from(hashToken(token.toLowerCase()), "utf8");
  const expected = Buffer.from(storedHash, "utf8");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function toIso(value: Date | string): string {
  return new Date(value).toISOString();
}

function toNullableIso(value: Date | string | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

function mapGame(row: GameRow): GameSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    rules: row.rules,
    gameType: row.game_type,
    difficulty: row.difficulty,
    config: row.config ?? {},
    active: row.active,
    sortOrder: row.sort_order,
    version: row.version,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapEventSummary(row: GameEventRow): GameEventSummary {
  return {
    id: row.id,
    gameId: row.game_id,
    gameSlug: row.game_slug,
    gameName: row.game_name,
    gameType: row.game_type,
    gameDifficulty: row.game_difficulty,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneSlug: row.zone_slug,
    createdBy: row.created_by,
    creatorDisplayName: row.creator_display_name,
    creatorUsername: row.creator_username,
    title: row.title,
    description: row.description,
    eligibility: row.eligibility,
    timezone: row.timezone,
    startsAt: toIso(row.starts_at),
    endsAt: toIso(row.ends_at),
    submissionOpensAt: toIso(row.submission_opens_at),
    submissionClosesAt: toIso(row.submission_closes_at),
    attemptLimit: row.attempt_limit,
    tieBreak: row.tie_break,
    recognition: row.recognition,
    cancellationPolicy: row.cancellation_policy,
    status: row.status,
    cancelledAt: toNullableIso(row.cancelled_at),
    cancelledReason: row.cancelled_reason,
    participantCount: row.participant_count,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapStanding(
  row: repository.StandingRow,
  rank: number,
  viewerId: string,
): GameStandingView {
  const username = row.username ?? "member";
  return {
    rank,
    scoreId: row.id,
    userId: row.user_id,
    username,
    displayName: row.display_name ?? username,
    image: row.image,
    bestScore: row.best_score,
    attemptsUsed: row.attempts_used,
    firstSubmittedAt: toNullableIso(row.first_submitted_at),
    lastSubmittedAt: toNullableIso(row.last_submitted_at),
    adjustmentCount: row.adjustment_count,
    isViewer: row.user_id === viewerId,
  };
}

function mapSessionInfo(session: SessionRow, event: EventCoreRow): GameSessionInfo {
  return {
    id: session.id,
    eventId: session.game_event_id,
    gameId: session.game_id,
    gameType: event.game_type,
    gameName: event.game_name,
    config: event.game_config ?? {},
    seed: session.seed,
    attemptNumber: session.attempt_number,
    startedAt: toIso(session.started_at),
    expiresAt: toIso(session.expires_at),
    endsAt: toIso(event.ends_at),
    submissionOpensAt: toIso(event.submission_opens_at),
    submissionClosesAt: toIso(event.submission_closes_at),
    eventStatus: event.status,
    gameActive: event.game_active,
  };
}

function mapCreatedSession(
  session: SessionRow,
  event: EventCoreRow,
  token: string,
): CreatedGameSession {
  return {
    ...mapSessionInfo(session, event),
    token,
  };
}

function mapResumeSession(session: SessionRow, event: EventCoreRow): ResumeSessionView {
  return {
    id: session.id,
    eventId: session.game_event_id,
    status: session.status,
    score: session.score,
    attemptNumber: session.attempt_number,
    startedAt: toIso(session.started_at),
    expiresAt: toIso(session.expires_at),
    submittedAt: toNullableIso(session.submitted_at),
    endsAt: toIso(event.ends_at),
    submissionOpensAt: toIso(event.submission_opens_at),
    submissionClosesAt: toIso(event.submission_closes_at),
    eventStatus: event.status,
    gameActive: event.game_active,
    gameType: event.game_type,
    gameName: event.game_name,
    config: event.game_config ?? {},
    seed: session.seed,
  };
}

function getConfigErrors(gameType: GameType, config: unknown): string[] | null {
  const result = validateGameConfig(gameType, config);
  if (result.valid) return null;
  return result.errors.length > 0 ? result.errors : ["Invalid game configuration."];
}

function assertConfigOrThrow(
  gameType: GameType,
  config: unknown,
  code = "GAME_CONFIG_INVALID",
): void {
  const errors = getConfigErrors(gameType, config);
  if (errors) {
    throw new AppError(code, "This game's configuration is invalid.", 409, { config: errors });
  }
}

export async function getViewerPlatformRole(userId: string): Promise<PlatformRole> {
  return getPlatformRole(userId);
}

export async function listActiveGames(): Promise<GameSummary[]> {
  const rows = await repository.listGames(true);
  const valid: GameSummary[] = [];
  for (const row of rows) {
    if (getConfigErrors(row.game_type, row.config)) continue;
    valid.push(mapGame(row));
  }
  return valid;
}

export async function getActiveGameBySlug(slug: string): Promise<GameSummary | null> {
  const row = await repository.findGameBySlug(slug.trim().toLowerCase());
  if (!row || !row.active) return null;
  return mapGame(row);
}

export async function listManageableZones(
  userId: string,
): Promise<{ zones: ManagedZoneOption[]; isPlatformAdmin: boolean }> {
  const admin = isPlatformAdmin(await repository.getPlatformRole(userId));
  const zones = await repository.listManageableZones(userId, admin);
  return { zones, isPlatformAdmin: admin };
}

export async function listGameEvents(
  userId: string,
  rawQuery: Record<string, unknown>,
): Promise<{ items: GameEventSummary[]; nextCursor: string | null }> {
  const parsed = gameEventListQuerySchema.safeParse(rawQuery);
  if (!parsed.success) throw invalidInput(parsed.error);
  const params = parsed.data;

  if (params.zoneId && !repository.isUuid(params.zoneId)) {
    throw new AppError("INVALID_INPUT", "Pick a valid Zone.", 422, {
      zoneId: ["Pick a valid Zone."],
    });
  }
  if (params.gameId && !repository.isUuid(params.gameId)) {
    throw new AppError("INVALID_INPUT", "Pick a valid game.", 422, {
      gameId: ["Pick a valid game."],
    });
  }

  let cursor: { startsAt: string; id: string } | null = null;
  if (params.cursor) {
    const decoded = decodeCursor(params.cursor);
    const startsAt = cursorIsoDate(decoded?.s);
    const id = cursorUuid(decoded?.id);
    if (!startsAt || !id) {
      throw new AppError("INVALID_INPUT", "The page cursor is invalid.", 422, {
        cursor: ["The page cursor is invalid."],
      });
    }
    cursor = { startsAt, id };
  }

  const admin = isPlatformAdmin(await repository.getPlatformRole(userId));
  const rows = await repository.listAccessibleEvents({
    viewerId: userId,
    isAdmin: admin,
    scope: params.scope,
    zoneId: params.zoneId ?? null,
    zoneSlug: params.zoneSlug ?? null,
    gameId: params.gameId ?? null,
    gameSlug: params.gameSlug ?? null,
    cursor,
    limit: params.limit + 1,
  });
  const hasMore = rows.length > params.limit;
  const page = hasMore ? rows.slice(0, params.limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(mapEventSummary),
    nextCursor: hasMore && last ? encodeCursor({ s: toIso(last.starts_at), id: last.id }) : null,
  };
}

export async function createGameEvent(userId: string, raw: unknown): Promise<GameEventDetail> {
  const parsed = createGameEventSchema.safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  const badContent = screenContentFields({
    title: input.title,
    description: input.description,
    eligibility: input.eligibility,
    recognition: input.recognition,
    cancellationPolicy: input.cancellationPolicy,
  });
  if (badContent) {
    throw new AppError("PROHIBITED_CONTENT", badContent.message, 422, {
      [badContent.field]: [badContent.message],
    });
  }

  await enforceRateLimit("gameEventCreate", `gameEventCreate:${userId}`);

  const platformRole = await getPlatformRole(userId);
  const admin = platformRole === "admin";

  let zoneName: string | null = null;
  if (input.zoneId === null) {
    if (!admin) {
      throw new AppError(
        "FORBIDDEN",
        "Only platform admins can schedule platform-wide game events.",
        403,
      );
    }
  } else {
    const zoneRow = await repository.findZoneForEvent(input.zoneId);
    if (!zoneRow || zoneRow.deleted_at) throw new NotFoundError("Zone not found.");
    if (zoneRow.archived_at) {
      throw new AppError("ZONE_ARCHIVED", "Archived Zones cannot host new game events.", 409);
    }
    const membership = await repository.getZoneMembership(input.zoneId, userId);
    const membershipRole = (membership?.role ?? null) as ZoneRole | null;
    if (!canCreateEventInZone(platformRole, input.zoneId, membershipRole)) {
      throw new AppError(
        "FORBIDDEN",
        "Only Zone owners, leaders, or platform admins can schedule events here.",
        403,
      );
    }
    zoneName = zoneRow.name;
  }

  const game = await repository.findGameById(input.gameId);
  if (!game) throw new NotFoundError("Game not found.");
  if (!game.active) {
    throw new AppError("GAME_INACTIVE", "This game is not active and cannot be scheduled.", 409);
  }
  assertConfigOrThrow(game.game_type, game.config);

  const fieldErrors: Record<string, string[]> = {};
  let startsAt = new Date(Number.NaN);
  let endsAt = new Date(Number.NaN);
  let submissionOpensAt = new Date(Number.NaN);
  let submissionClosesAt = new Date(Number.NaN);
  try {
    startsAt = zonedWallTimeToUtc(input.startLocal, input.timezone);
    if (Number.isNaN(startsAt.getTime())) fieldErrors.startLocal = ["Enter a valid start time."];
  } catch {
    fieldErrors.startLocal = ["Enter a valid start time."];
  }
  try {
    endsAt = zonedWallTimeToUtc(input.endLocal, input.timezone);
    if (Number.isNaN(endsAt.getTime())) fieldErrors.endLocal = ["Enter a valid end time."];
  } catch {
    fieldErrors.endLocal = ["Enter a valid end time."];
  }
  try {
    submissionOpensAt = zonedWallTimeToUtc(input.submissionOpensLocal, input.timezone);
    if (Number.isNaN(submissionOpensAt.getTime())) {
      fieldErrors.submissionOpensLocal = ["Enter a valid submission open time."];
    }
  } catch {
    fieldErrors.submissionOpensLocal = ["Enter a valid submission open time."];
  }
  try {
    submissionClosesAt = zonedWallTimeToUtc(input.submissionClosesLocal, input.timezone);
    if (Number.isNaN(submissionClosesAt.getTime())) {
      fieldErrors.submissionClosesLocal = ["Enter a valid submission close time."];
    }
  } catch {
    fieldErrors.submissionClosesLocal = ["Enter a valid submission close time."];
  }

  if (Object.keys(fieldErrors).length === 0) {
    if (startsAt.getTime() >= endsAt.getTime()) {
      fieldErrors.endLocal = ["The end time must be after the start time."];
    }
    if (submissionOpensAt.getTime() < startsAt.getTime()) {
      fieldErrors.submissionOpensLocal = ["Submissions cannot open before the event starts."];
    }
    if (submissionClosesAt.getTime() < submissionOpensAt.getTime()) {
      fieldErrors.submissionClosesLocal = ["Submissions must close at or after they open."];
    }
    if (submissionOpensAt.getTime() > endsAt.getTime()) {
      fieldErrors.submissionOpensLocal = ["Submissions must open before the event ends."];
    }
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw new AppError("INVALID_INPUT", "Please check the event schedule.", 422, fieldErrors);
  }

  const eventId = await withTransaction(async (client) => {
    const id = await repository.insertGameEvent(client, {
      zoneId: input.zoneId,
      gameId: input.gameId,
      createdBy: userId,
      title: input.title,
      description: input.description,
      eligibility: input.eligibility ?? null,
      timezone: input.timezone,
      startsAt,
      endsAt,
      submissionOpensAt,
      submissionClosesAt,
      attemptLimit: input.attemptLimit,
      recognition: input.recognition,
      cancellationPolicy: input.cancellationPolicy,
    });

    await writeAudit(client, {
      actorUserId: userId,
      action: "game_event.created",
      entityType: "game_event",
      entityId: id,
      metadata: {
        gameId: game.id,
        zoneId: input.zoneId,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      },
    });

    if (input.zoneId) {
      await repository.insertZoneMemberEventNotifications(client, {
        zoneId: input.zoneId,
        excludeUserId: userId,
        title: `New ${game.name} event: ${input.title}`.slice(0, 160),
        body: `A new quest game event is open in ${zoneName ?? "your Zone"}. Open it to review the rules and play.`.slice(
          0,
          2000,
        ),
        linkPath: `/games/events/${id}`,
        data: { eventId: id, gameId: game.id, zoneId: input.zoneId },
      });
    }

    await enqueueOutbox(client, "game.event.published", {
      eventId: id,
      gameId: game.id,
      zoneId: input.zoneId,
      createdBy: userId,
    });

    return id;
  });

  const created = await repository.findEventRowById(eventId);
  if (!created) throw new AppError("CREATE_FAILED", "Could not create the game event.", 500);
  return buildEventDetail(created, userId);
}

export async function cancelGameEvent(
  userId: string,
  eventId: string,
  raw: unknown,
): Promise<GameEventDetail> {
  if (!repository.isUuid(eventId)) throw new NotFoundError("Game event not found.");
  const parsed = cancelGameEventSchema.safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error);

  const platformRole = await getPlatformRole(userId);
  const existing = await repository.findEventRowById(eventId);
  if (!existing) throw new NotFoundError("Game event not found.");

  const membership = existing.zone_id
    ? await repository.getZoneMembership(existing.zone_id, userId)
    : null;
  const membershipRole = (membership?.role ?? null) as ZoneRole | null;
  const visible = canViewEvent({
    zoneId: existing.zone_id,
    zoneVisibility: existing.zone_visibility,
    zoneDeleted: Boolean(existing.zone_deleted_at),
    zoneRole: membershipRole,
    platformRole,
  });
  if (!visible) throw new NotFoundError("Game event not found.");

  if (
    !canManageEvent({
      actorId: userId,
      createdBy: existing.created_by,
      platformRole,
      zoneId: existing.zone_id,
      zoneRole: membershipRole,
    })
  ) {
    throw new AppError("FORBIDDEN", "You cannot cancel this game event.", 403);
  }
  if (existing.status === "cancelled") {
    throw new AppError("EVENT_CANCELLED", "This game event is already cancelled.", 409);
  }

  await withTransaction(async (client) => {
    const core = await repository.findEventCoreForUpdate(client, eventId);
    if (!core) throw new NotFoundError("Game event not found.");
    if (core.status === "cancelled") {
      throw new AppError("EVENT_CANCELLED", "This game event is already cancelled.", 409);
    }
    await repository.cancelEventRow(client, eventId, parsed.data.reason);
    await writeAudit(client, {
      actorUserId: userId,
      action: "game_event.cancelled",
      entityType: "game_event",
      entityId: eventId,
      metadata: {
        reason: parsed.data.reason,
        gameId: core.game_id,
        zoneId: core.zone_id,
      },
    });
    await repository.insertParticipantEventNotifications(client, {
      eventId,
      excludeUserId: userId,
      title: `Event cancelled: ${core.title}`.slice(0, 160),
      body: `"${core.title}" was cancelled. Reason: ${parsed.data.reason}`.slice(0, 2000),
      linkPath: `/games/events/${eventId}`,
      data: { eventId, gameId: core.game_id, zoneId: core.zone_id, reason: parsed.data.reason },
    });
    await enqueueOutbox(client, "game.event.cancelled", {
      eventId,
      gameId: core.game_id,
      zoneId: core.zone_id,
      cancelledBy: userId,
      reason: parsed.data.reason,
    });
  });

  const updated = await repository.findEventRowById(eventId);
  if (!updated) throw new NotFoundError("Game event not found.");
  return buildEventDetail(updated, userId);
}

async function buildEventDetail(row: GameEventRow, viewerId: string): Promise<GameEventDetail> {
  const gameRow = await repository.findGameById(row.game_id);
  const game: GameSummary = gameRow
    ? mapGame(gameRow)
    : {
        id: row.game_id,
        slug: row.game_slug,
        name: row.game_name,
        description: "",
        rules: "",
        gameType: row.game_type,
        difficulty: row.game_difficulty,
        config: {},
        active: row.game_active,
        sortOrder: 0,
        version: row.game_version,
        createdAt: toIso(row.created_at),
        updatedAt: toIso(row.updated_at),
      };

  const platformRole = await getPlatformRole(viewerId);
  const membership = row.zone_id ? await repository.getZoneMembership(row.zone_id, viewerId) : null;
  const membershipRole = (membership?.role ?? null) as ZoneRole | null;
  const viewerProfile = await repository.findUserGameProfile(viewerId);
  const score = await repository.findScoreByEventUser(row.id, viewerId);
  const sessions = await repository.getUserSessionSummary(row.id, viewerId);
  const standingsRows = await repository.listEventStandings(row.id);
  const standings = standingsRows.map((standing, index) =>
    mapStanding(standing, index + 1, viewerId),
  );

  const isMember = row.zone_id ? membershipRole !== null : true;
  const attemptsUsed = sessions.total;
  const attemptsRemaining = Math.max(0, row.attempt_limit - attemptsUsed);
  const hasInProgressSession = sessions.inProgress > 0;
  const now = new Date();

  let playBlockedReason: string | null = null;
  if (row.status === "cancelled") playBlockedReason = "EVENT_CANCELLED";
  else if (row.status !== "published") playBlockedReason = "EVENT_NOT_OPEN";
  else if (!row.game_active) playBlockedReason = "GAME_INACTIVE";
  else if (now.getTime() > new Date(row.submission_closes_at).getTime()) {
    playBlockedReason = "SUBMISSION_CLOSED";
  } else if (now.getTime() < new Date(row.starts_at).getTime()) {
    playBlockedReason = "EVENT_NOT_STARTED";
  } else if (now.getTime() > new Date(row.ends_at).getTime()) {
    playBlockedReason = "EVENT_ENDED";
  } else if (!isMember) playBlockedReason = "NOT_ZONE_MEMBER";
  else if (!viewerProfile?.onboarded_at) playBlockedReason = "ONBOARDING_REQUIRED";
  else if (!viewerProfile.age_confirmed_at) playBlockedReason = "AGE_REQUIRED";
  else if (attemptsRemaining <= 0 && !hasInProgressSession) {
    playBlockedReason = "ATTEMPT_LIMIT_REACHED";
  } else if (getConfigErrors(row.game_type, row.game_config)) {
    playBlockedReason = "GAME_CONFIG_INVALID";
  }

  const canManage = canManageEvent({
    actorId: viewerId,
    createdBy: row.created_by,
    platformRole,
    zoneId: row.zone_id,
    zoneRole: membershipRole,
  });

  return {
    ...mapEventSummary(row),
    game,
    zone: row.zone_id
      ? { id: row.zone_id, name: row.zone_name ?? "Zone", slug: row.zone_slug ?? "" }
      : null,
    standings,
    viewer: {
      canManage,
      canCancel: canManage && row.status !== "cancelled",
      canPlay: playBlockedReason === null,
      playBlockedReason,
      zoneRole: membershipRole,
      isMember,
      attemptsUsed,
      attemptsRemaining,
      bestScore: score?.best_score ?? null,
      hasSubmitted: (score?.attempts_used ?? 0) > 0,
      hasInProgressSession,
    },
  };
}

export async function dispatchGameEventNotifications(
  now: Date = new Date(),
): Promise<{ reminders: number; results: number }> {
  return withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('game_event_notifications'))");
    const reminders = await repository.insertGameEventReminderNotifications(client, now);
    const results = await repository.insertGameEventResultNotifications(client, now);
    return { reminders, results };
  });
}

export async function getGameEventDetail(
  userId: string,
  eventId: string,
): Promise<GameEventDetail | null> {
  if (!repository.isUuid(eventId)) return null;
  const row = await repository.findEventRowById(eventId);
  if (!row) return null;

  const platformRole = await getPlatformRole(userId);
  const membership = row.zone_id ? await repository.getZoneMembership(row.zone_id, userId) : null;
  const membershipRole = (membership?.role ?? null) as ZoneRole | null;

  const visible = canViewEvent({
    zoneId: row.zone_id,
    zoneVisibility: row.zone_visibility,
    zoneDeleted: Boolean(row.zone_deleted_at),
    zoneRole: membershipRole,
    platformRole,
  });
  if (!visible) return null;

  if (row.status === "draft") {
    const canManage = canManageEvent({
      actorId: userId,
      createdBy: row.created_by,
      platformRole,
      zoneId: row.zone_id,
      zoneRole: membershipRole,
    });
    if (!canManage) return null;
  }

  return buildEventDetail(row, userId);
}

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

export async function listAdminGames(userId: string): Promise<GameSummary[]> {
  await requirePlatformAdmin(userId);
  const rows = await repository.listGames(false);
  return rows.map(mapGame);
}

export async function createAdminGame(userId: string, raw: unknown): Promise<GameSummary> {
  await requirePlatformAdmin(userId);
  const parsed = createGameAdminSchema.safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  await enforceRateLimit("adminConfig", `adminConfig:${userId}`);

  const errors = getConfigErrors(input.gameType, input.config);
  if (errors) {
    throw new AppError("INVALID_INPUT", "Please check the game configuration.", 422, {
      config: errors,
    });
  }

  try {
    const created = await withTransaction(async (client) => {
      const row = await repository.insertGame(
        client,
        {
          slug: input.slug,
          name: input.name,
          description: input.description,
          rules: input.rules,
          gameType: input.gameType,
          difficulty: input.difficulty,
          config: input.config,
          active: input.active,
          sortOrder: input.sortOrder,
        },
        userId,
      );
      await writeAudit(client, {
        actorUserId: userId,
        action: "game.created",
        entityType: "game",
        entityId: row.id,
        metadata: {
          slug: row.slug,
          gameType: row.game_type,
          active: row.active,
          sortOrder: row.sort_order,
        },
      });
      return row;
    });
    return mapGame(created);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("SLUG_TAKEN", "That slug is already in use.", 409, {
        slug: ["That slug is already in use."],
      });
    }
    throw error;
  }
}

export async function updateAdminGame(
  userId: string,
  gameId: string,
  raw: unknown,
): Promise<GameSummary> {
  await requirePlatformAdmin(userId);
  if (!repository.isUuid(gameId)) throw new NotFoundError("Game not found.");
  const parsed = updateGameAdminSchema.safeParse(raw);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  await enforceRateLimit("adminConfig", `adminConfig:${userId}`);

  const existing = await repository.findGameById(gameId);
  if (!existing) throw new NotFoundError("Game not found.");

  const nextGameType = input.gameType ?? existing.game_type;
  const nextConfig = input.config ?? existing.config;
  const errors = getConfigErrors(nextGameType, nextConfig);
  if (errors) {
    throw new AppError("INVALID_INPUT", "Please check the game configuration.", 422, {
      config: errors,
    });
  }

  const patch: GamePatch = {};
  if (input.slug !== undefined) patch.slug = input.slug;
  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.rules !== undefined) patch.rules = input.rules;
  if (input.gameType !== undefined) patch.game_type = input.gameType;
  if (input.difficulty !== undefined) patch.difficulty = input.difficulty;
  if (input.config !== undefined) patch.config = input.config;
  if (input.active !== undefined) patch.active = input.active;
  if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;

  try {
    const updated = await withTransaction(async (client) => {
      const row = await repository.updateGame(client, gameId, patch);
      if (!row) throw new NotFoundError("Game not found.");
      await writeAudit(client, {
        actorUserId: userId,
        action: "game.updated",
        entityType: "game",
        entityId: gameId,
        metadata: {
          changedFields: Object.keys(patch),
          version: row.version,
          previousVersion: existing.version,
        },
      });
      return row;
    });
    return mapGame(updated);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("SLUG_TAKEN", "That slug is already in use.", 409, {
        slug: ["That slug is already in use."],
      });
    }
    throw error;
  }
}

import "server-only";
import { withTransaction } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import { decodeCursor, encodeCursor, cursorIsoDate, cursorUuid } from "@/lib/cursor";
import { sortByOwnZoneFirst } from "@/lib/zone-priority";
import { zonedWallTimeToUtc } from "@/lib/time";
import { enqueueOutbox, writeAudit } from "@/modules/shared/events";
import { screenContentFields } from "@/modules/safety/content-policy";
import * as repository from "@/modules/games/repository";
import * as zonesRepository from "@/modules/zones/repository";
import type { GameEventRow } from "@/modules/games/repository";
import {
  canCreateEventInZone,
  canManageEvent,
  canViewEvent,
  type ZoneRole,
} from "@/modules/games/policy";
import {
  cancelGameEventSchema,
  createGameEventSchema,
  gameEventListQuerySchema,
} from "@/modules/games/schema";
import type { GameEventDetail, GameEventSummary, GameSummary } from "@/modules/games/types";
import { invalidInput, isPlatformAdmin, getPlatformRole, enforceRateLimit, toIso } from "./shared";
import { mapGame, mapEventSummary, mapStanding } from "./mappers";
import { getConfigErrors, assertConfigOrThrow } from "./config";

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
  const ownZoneIds = await zonesRepository.listViewerZoneIds(userId);
  const items = sortByOwnZoneFirst(page.map(mapEventSummary), ownZoneIds);
  return {
    items,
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
      submissionOpensAt = startsAt;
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

import "server-only";
import type { PoolClient } from "pg";
import { cursorUuid, decodeCursor, encodeCursor } from "@/lib/cursor";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { normalizeCoarsePoint } from "@/lib/maps/geo";
import { sortByOwnZoneFirst } from "@/lib/zone-priority";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { formatInTimeZone, zonedWallTimeToUtc } from "@/lib/time";
import {
  ACTIVITY_FORMATS,
  VENUE_VISIBILITIES,
  canManageActivity,
  canSeeExactVenue,
  canSeeOnlineJoinUrl,
  canViewActivity,
  canViewParticipantList,
  capacityInfo,
  evaluateRsvp,
  isActivityOrganizer,
  venueRevealHint,
  type VenueVisibility,
} from "@/modules/activities/policy";
import * as moderationRepository from "@/modules/moderation/repository";
import * as repository from "@/modules/activities/repository";
import type { ActivityParticipantRow, ActivityRow } from "@/modules/activities/repository";
import {
  activityListQuerySchema,
  cancelActivitySchema,
  createActivitySchema,
  markAttendanceSchema,
} from "@/modules/activities/schema";
import type {
  ActivityDetail,
  ActivityListResult,
  ActivityParticipantView,
  ActivitySummary,
} from "@/modules/activities/types";
import { screenContentFields } from "@/modules/safety/content-policy";
import { hasBlockBetween, isBlockedEitherWay } from "@/modules/safety/repository";
import { enqueueOutbox, isCheckViolation } from "@/modules/shared/events";
import {
  canCreateActivityInZone,
  normalizeMemberPermissions,
  normalizeCategory,
  type MemberPermissions,
  type ZoneRole,
} from "@/modules/zones/policy";
import * as zonesRepository from "@/modules/zones/repository";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalidInput(error: {
  flatten: () => { fieldErrors: Record<string, string[]> };
}): AppError {
  return new AppError(
    "INVALID_INPUT",
    "Check the highlighted fields.",
    422,
    error.flatten().fieldErrors,
  );
}

async function enforceRateLimit(key: string, policy: { limit: number; windowSeconds: number }) {
  const result = await consumeRateLimit(key, policy.limit, policy.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNumberOrNull(value: string | number | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isOrganizerFor(viewerId: string, row: ActivityRow, viewerRole: ZoneRole | null): boolean {
  return isActivityOrganizer({
    viewerId,
    hostId: row.created_by,
    zoneOwnerId: row.zone_owner_id,
    zoneRole: viewerRole,
  });
}

export function activitySummaryFromRow(row: ActivityRow, viewerId: string): ActivitySummary {
  return toSummary(row, isOrganizerFor(viewerId, row, row.viewer_zone_role ?? null));
}

function toSummary(row: ActivityRow, isOrganizer: boolean): ActivitySummary {
  const goingCount = Number(row.going_count ?? 0);
  const capacity = row.capacity === null ? null : Number(row.capacity);
  const capacityState = capacityInfo(capacity, goingCount);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    format: row.format,
    startAt: toIso(row.start_at) ?? new Date(0).toISOString(),
    endAt: toIso(row.end_at) ?? new Date(0).toISOString(),
    timezone: row.timezone,
    category: row.category,
    hostName: row.host_label ?? row.host_display_name ?? row.host_username ?? "Zone host",
    hostUsername: row.host_username,
    hostImage: row.host_image,
    hostLabel: row.host_label,
    zoneId: row.zone_id,
    zoneSlug: row.zone_slug,
    zoneName: row.zone_name,
    capacity,
    goingCount,
    capacityState: capacityState.state,
    remainingSeats: capacityState.remaining,
    status: row.status,
    accessibility: Array.isArray(row.accessibility) ? row.accessibility : [],
    venueVisibility: row.venue_visibility,
    areaLabel: row.area_label,
    countryCode: row.country_code,
    latCoarse: toNumberOrNull(row.lat_coarse),
    lngCoarse: toNumberOrNull(row.lng_coarse),
    viewerRsvp: row.viewer_rsvp,
    isOrganizer,
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
    cancelledAt: toIso(row.cancelled_at),
  };
}

function toParticipant(
  row: ActivityParticipantRow,
  includeAttendance: boolean,
): ActivityParticipantView {
  return {
    userId: row.user_id,
    username: row.username ?? "",
    displayName: row.display_name ?? row.username ?? "Zonbify member",
    image: row.image,
    rsvpCreatedAt: toIso(row.rsvp_created_at) ?? new Date(0).toISOString(),
    attended: includeAttendance ? row.attended === true : null,
    markedAt: includeAttendance ? toIso(row.marked_at) : null,
  };
}

interface VisibleActivity {
  row: ActivityRow;
  isOrganizer: boolean;
}

/**
 * Loads an activity row and applies visibility/block rules. Returns null when the
 * viewer must see a 404. Never returns a row for private Zones to non-members.
 */
async function loadVisibleActivity(
  viewerId: string,
  activityId: string,
): Promise<VisibleActivity | null> {
  if (!UUID_PATTERN.test(activityId)) return null;
  const row = await repository.findActivityRow(activityId, viewerId);
  if (!row || row.zone_deleted_at) return null;
  const viewerRole = row.viewer_zone_role ?? null;
  const isOrganizer = isOrganizerFor(viewerId, row, viewerRole);
  let blocked = false;
  if (!isOrganizer) {
    const blockedHost = await hasBlockBetween(viewerId, row.created_by);
    const blockedOwner =
      row.zone_owner_id === row.created_by
        ? blockedHost
        : await hasBlockBetween(viewerId, row.zone_owner_id);
    blocked = blockedHost || blockedOwner;
  }
  const canView = canViewActivity({
    zoneVisibility: row.zone_visibility,
    zoneDeleted: false,
    viewerZoneRole: viewerRole,
    viewerId,
    hostId: row.created_by,
    zoneOwnerId: row.zone_owner_id,
    blockedWithOrganizers: blocked && viewerId !== row.zone_owner_id,
  });
  if (!canView) return null;
  return { row, isOrganizer };
}

async function hasBlockBetweenForViewer(viewerId: string, otherId: string): Promise<boolean> {
  if (viewerId === otherId) return false;
  return hasBlockBetween(viewerId, otherId);
}

async function buildDetail(viewerId: string, visible: VisibleActivity): Promise<ActivityDetail> {
  const { row, isOrganizer } = visible;
  const viewerRole = row.viewer_zone_role ?? null;
  const hasGoingRsvp = row.viewer_rsvp === "going";
  const cancelled = row.status === "cancelled";
  const summary = toSummary(row, isOrganizer);
  const venueRevealed = canSeeExactVenue({
    format: row.format,
    venueVisibility: row.venue_visibility,
    cancelled,
    isOrganizer,
    viewerZoneRole: viewerRole,
    hasGoingRsvp,
  });
  const hasVenueFields = Boolean(
    row.exact_venue_name || row.exact_venue_address || row.exact_venue_notes,
  );
  const onlineJoinUrl = canSeeOnlineJoinUrl({
    format: row.format,
    cancelled,
    isOrganizer,
    hasGoingRsvp,
  })
    ? row.online_join_url
    : null;
  const venueHint = venueRevealHint({
    format: row.format,
    venueVisibility: row.venue_visibility,
    cancelled,
    isOrganizer,
    hasGoingRsvp,
    viewerIsZoneMember: Boolean(viewerRole),
  });

  let participants: ActivityParticipantView[] | null = null;
  if (canViewParticipantList({ isOrganizer, hasGoingRsvp })) {
    const rows = await repository.listParticipants(row.id);
    participants = rows.map((participant) => toParticipant(participant, isOrganizer));
  }
  const zoneRules = await zonesRepository.listZoneRules(row.zone_id);

  const rsvpDecision = evaluateRsvp({
    activityStatus: row.status,
    startAt: row.start_at,
    endAt: row.end_at,
    capacity: row.capacity,
    goingCount: summary.goingCount,
    existingRsvp: row.viewer_rsvp,
    zoneVisibility: row.zone_visibility,
    viewerZoneRole: viewerRole,
    isHost: viewerId === row.created_by,
    blockedWithOrganizers: false,
  });
  const viewerCanRsvp = rsvpDecision.status === "allowed";
  const rsvpBlockedReason = rsvpDecision.status === "forbidden" ? rsvpDecision.message : null;

  return {
    ...summary,
    eligibility: row.eligibility,
    safetyNotes: row.safety_notes,
    cancellationPolicy: row.cancellation_policy,
    cancelReason: row.cancel_reason,
    exactVenue:
      venueRevealed && hasVenueFields
        ? {
            name: row.exact_venue_name,
            address: row.exact_venue_address,
            notes: row.exact_venue_notes,
          }
        : null,
    venueRevealed,
    venueHint,
    onlineJoinUrl,
    viewerCanManage: canManageActivity({
      viewerId,
      hostId: row.created_by,
      zoneOwnerId: row.zone_owner_id,
      zoneRole: viewerRole,
    }),
    viewerCanRsvp,
    rsvpBlockedReason,
    viewerZoneRole: viewerRole,
    zoneRules: zoneRules.map((rule) => ({ id: rule.id, title: rule.title, body: rule.body })),
    participants,
    participantCount: summary.goingCount,
  };
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function getActivityById(
  viewerId: string,
  activityId: string,
): Promise<ActivityDetail | null> {
  const visible = await loadVisibleActivity(viewerId, activityId);
  if (!visible) return null;
  return buildDetail(viewerId, visible);
}

export async function listActivities(
  viewerId: string,
  rawQuery: unknown,
): Promise<ActivityListResult> {
  const parsed = activityListQuerySchema.safeParse(rawQuery);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`discovery:activities:${viewerId}`, RATE_LIMIT_POLICIES.discoveryQuery);
  const decoded = decodeCursor(parsed.data.cursor);
  const cursor =
    decoded && typeof decoded.s === "string" && cursorUuid(decoded.id)
      ? { startAt: decoded.s, id: decoded.id as string }
      : null;
  const limit = parsed.data.limit;

  let rows: ActivityRow[];
  if (parsed.data.view === "zone") {
    const zoneId = parsed.data.zoneId;
    if (!zoneId || !UUID_PATTERN.test(zoneId)) {
      throw new AppError("INVALID_INPUT", "Pick a valid Zone.", 422, {
        zoneId: ["Pick a valid Zone."],
      });
    }
    const zone = await zonesRepository.findZoneRowById(zoneId);
    if (!zone || zone.deleted_at) throw new NotFoundError("Zone not found.");
    const membership = await zonesRepository.getMembership(zone.id, viewerId);
    if (zone.visibility === "private" && !membership) throw new NotFoundError("Zone not found.");
    if (zone.owner_id !== viewerId && (await hasBlockBetweenForViewer(viewerId, zone.owner_id))) {
      throw new NotFoundError("Zone not found.");
    }
    rows = await repository.listZoneUpcomingActivities({
      viewerId,
      zoneId,
      cursor,
      limit: limit + 1,
    });
  } else if (parsed.data.view === "mine") {
    rows = await repository.listMyUpcomingActivities({ viewerId, cursor, limit: limit + 1 });
  } else {
    rows = await repository.listUpcomingPublicActivities({ viewerId, cursor, limit: limit + 1 });
  }

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const ownZoneIds = await zonesRepository.listViewerZoneIds(viewerId);
  const items = sortByOwnZoneFirst(
    page.map((row) => toSummary(row, isOrganizerFor(viewerId, row, row.viewer_zone_role ?? null))),
    ownZoneIds,
  );
  return {
    items,
    nextCursor:
      hasMore && last ? encodeCursor({ s: toIso(last.start_at) ?? "", id: last.id }) : null,
  };
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export async function createActivity(viewerId: string, rawInput: unknown): Promise<ActivityDetail> {
  const parsed = createActivitySchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;

  const badContent = screenContentFields({
    title: input.title,
    description: input.description,
    safetyNotes: input.safetyNotes,
    eligibility: input.eligibility,
    hostLabel: input.hostLabel,
    cancellationPolicy: input.cancellationPolicy,
    exactVenueName: input.exactVenueName,
    exactVenueAddress: input.exactVenueAddress,
    exactVenueNotes: input.exactVenueNotes,
  });
  if (badContent) {
    throw new AppError("PROHIBITED_CONTENT", badContent.message, 422, {
      [badContent.field]: [badContent.message],
    });
  }

  let startAt: Date;
  let endAt: Date;
  try {
    startAt = zonedWallTimeToUtc(input.startLocal, input.timezone);
    endAt = zonedWallTimeToUtc(input.endLocal, input.timezone);
  } catch {
    throw new AppError("INVALID_INPUT", "Check the start, end and timezone fields.", 422, {
      startLocal: ["Pick a valid start date and time."],
    });
  }
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    throw new AppError("INVALID_INPUT", "Pick valid start and end times.", 422, {
      startLocal: ["Pick a valid start date and time."],
    });
  }
  if (startAt.getTime() >= endAt.getTime()) {
    throw new AppError("INVALID_INPUT", "End time must be after the start time.", 422, {
      endLocal: ["End time must be after the start time."],
    });
  }
  if (startAt.getTime() <= Date.now()) {
    const now = new Date();
    const nowLabel = formatInTimeZone(now, input.timezone) || now.toISOString();
    const startLabel = formatInTimeZone(startAt, input.timezone) || startAt.toISOString();
    const message = `Start time must be in the future. It is currently ${nowLabel} (${input.timezone}); you entered ${startLabel}. Choose a later start time.`;
    throw new AppError("INVALID_INPUT", message, 422, {
      startLocal: [message],
    });
  }

  await enforceRateLimit(`activity:create:${viewerId}`, RATE_LIMIT_POLICIES.activityCreate);

  const zone = await zonesRepository.findZoneRowById(input.zoneId);
  if (!zone || zone.deleted_at) throw new NotFoundError("Zone not found.");
  const membership = await zonesRepository.getMembership(zone.id, viewerId);
  const role = membership?.role ?? null;
  if (zone.visibility === "private" && !role) throw new NotFoundError("Zone not found.");
  if (zone.owner_id !== viewerId && (await hasBlockBetweenForViewer(viewerId, zone.owner_id))) {
    throw new NotFoundError("Zone not found.");
  }
  const permissions: MemberPermissions = normalizeMemberPermissions(zone.member_permissions);
  if (!canCreateActivityInZone(role, permissions)) {
    throw new AppError(
      "FORBIDDEN",
      role
        ? "Your Zone role does not allow creating activities. Ask the owner for permission."
        : "Join this Zone to create activities here.",
      403,
    );
  }
  if (zone.archived_at) {
    throw new AppError("ZONE_ARCHIVED", "Restore the Zone before creating activities.", 409);
  }

  const isOnline = input.format === "online";
  const coords =
    !isOnline && input.lat !== undefined && input.lng !== undefined
      ? normalizeCoarsePoint(input.lat, input.lng)
      : null;
  const venueVisibility: VenueVisibility = input.venueVisibility;

  const newRow: repository.NewActivityRow = {
    zoneId: zone.id,
    createdBy: viewerId,
    title: input.title,
    description: input.description,
    format: input.format,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    timezone: input.timezone,
    hostLabel: input.hostLabel ?? null,
    capacity: input.capacity,
    eligibility: input.eligibility ?? null,
    category: normalizeCategory(input.category),
    accessibility: input.accessibility,
    safetyNotes: input.safetyNotes,
    cancellationPolicy: input.cancellationPolicy,
    venueVisibility,
    areaLabel: isOnline ? (input.areaLabel ?? "Online") : (input.areaLabel ?? null),
    countryCode: isOnline ? (input.countryCode ?? null) : (input.countryCode ?? null),
    latCoarse: coords?.lat ?? null,
    lngCoarse: coords?.lng ?? null,
    exactVenueName: isOnline ? null : (input.exactVenueName ?? null),
    exactVenueAddress: isOnline ? null : (input.exactVenueAddress ?? null),
    exactVenueNotes: isOnline ? null : (input.exactVenueNotes ?? null),
    onlineJoinUrl: input.format === "offline" ? null : (input.onlineJoinUrl ?? null),
  };

  let activityId: string;
  try {
    activityId = await zonesRepository.withTransaction(async (client) =>
      repository.insertActivity(client, newRow),
    );
  } catch (error) {
    if (isCheckViolation(error)) {
      throw new AppError("INVALID_INPUT", "Check the activity details and try again.", 422);
    }
    throw error;
  }
  const detail = await getActivityById(viewerId, activityId);
  if (!detail) throw new NotFoundError("Activity not found.");
  return detail;
}

// ---------------------------------------------------------------------------
// RSVP / cancel / attendance
// ---------------------------------------------------------------------------

export interface RsvpResult {
  status: "going";
  goingCount: number;
  alreadyGoing: boolean;
  capacityState: "unlimited" | "open" | "full";
}

export async function rsvpActivity(userId: string, activityId: string): Promise<RsvpResult> {
  return respondToActivity(userId, activityId, "going");
}

export function respondToActivity(userId: string, activityId: string, answer: "going"): Promise<RsvpResult>;
export function respondToActivity(userId: string, activityId: string, answer: "decline"): Promise<{ status: "cancelled" }>;
export async function respondToActivity(userId: string, activityId: string, answer: "going" | "decline") {
  if (!UUID_PATTERN.test(activityId)) throw new NotFoundError("Activity not found.");
  await enforceRateLimit(`activity:rsvp:${userId}`, RATE_LIMIT_POLICIES.activityRsvp);
  return zonesRepository.withTransaction(async (client: PoolClient) => {
    const locked = await repository.lockActivity(client, activityId);
    if (!locked || locked.zone_deleted_at) throw new NotFoundError("Activity not found.");
    if (await moderationRepository.isUserZoneRestricted(userId, locked.zone_id, client)) {
      throw new AppError(
        "ZONE_RESTRICTED",
        "Your participation in this Zone is temporarily restricted.",
        403,
      );
    }
    const isHost = locked.created_by === userId;
    const viewerRole = await repository.getViewerZoneRole(client, locked.zone_id, userId);
    const existing = await repository.getRsvpForUpdate(client, activityId, userId);
    const goingCount = await repository.countGoingRsvps(client, activityId);
    const blockedWithOrganizers =
      !isHost &&
      ((await isBlockedEitherWay(client, userId, locked.created_by)) ||
        (locked.zone_owner_id !== userId &&
          (await isBlockedEitherWay(client, userId, locked.zone_owner_id))));
    const decision = evaluateRsvp({
      activityStatus: locked.status,
      startAt: locked.start_at,
      endAt: locked.end_at,
      capacity: locked.capacity,
      goingCount,
      existingRsvp: existing?.status ?? null,
      zoneVisibility: locked.zone_visibility,
      viewerZoneRole: viewerRole,
      isHost,
      blockedWithOrganizers,
    });
    if (decision.status === "forbidden" && !(answer === "decline" && decision.code === "ACTIVITY_FULL")) {
      throw new AppError(decision.code, decision.message, decision.httpStatus);
    }
    if (answer === "decline") {
      if (existing?.status === "going") {
        throw new AppError("ALREADY_GOING", "You already have a spot. Cancel your RSVP to release it.", 409);
      }
      await repository.declineInvitation(client, activityId, userId);
      return { status: "cancelled" as const };
    }
    if (decision.status === "already_going") {
      return {
        status: "going" as const,
        goingCount,
        alreadyGoing: true,
        capacityState: capacityInfo(locked.capacity, goingCount).state,
      };
    }
    await repository.setRsvpGoing(client, activityId, userId);
    await enqueueOutbox(client, "activity.rsvp_created", { activityId, userId });
    const nextCount = goingCount + 1;
    return {
      status: "going" as const,
      goingCount: nextCount,
      alreadyGoing: false,
      capacityState: capacityInfo(locked.capacity, nextCount).state,
    };
  });
}

export interface CancelRsvpResult {
  status: "cancelled";
  cancelled: boolean;
  goingCount: number;
}

export async function cancelRsvp(userId: string, activityId: string): Promise<CancelRsvpResult> {
  if (!UUID_PATTERN.test(activityId)) throw new NotFoundError("Activity not found.");
  return zonesRepository.withTransaction(async (client) => {
    const locked = await repository.lockActivity(client, activityId);
    if (!locked || locked.zone_deleted_at) throw new NotFoundError("Activity not found.");
    const changed = await repository.setRsvpCancelled(client, activityId, userId);
    if (changed) {
      await enqueueOutbox(client, "activity.rsvp_cancelled", { activityId, userId });
    }
    const goingCount = await repository.countGoingRsvps(client, activityId);
    return { status: "cancelled" as const, cancelled: changed, goingCount };
  });
}

export async function cancelActivity(
  userId: string,
  activityId: string,
  rawInput: unknown,
): Promise<ActivityDetail> {
  const parsed = cancelActivitySchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const badContent = screenContentFields({ reason: parsed.data.reason });
  if (badContent) {
    throw new AppError("PROHIBITED_CONTENT", badContent.message, 422, {
      reason: [badContent.message],
    });
  }
  const visible = await loadVisibleActivity(userId, activityId);
  if (!visible) throw new NotFoundError("Activity not found.");
  const viewerRole = visible.row.viewer_zone_role ?? null;
  if (
    !canManageActivity({
      viewerId: userId,
      hostId: visible.row.created_by,
      zoneOwnerId: visible.row.zone_owner_id,
      zoneRole: viewerRole,
    })
  ) {
    throw new AppError("FORBIDDEN", "Only the host or Zone leaders can cancel this activity.", 403);
  }
  if (visible.row.status === "cancelled") {
    throw new AppError("ACTIVITY_ALREADY_CANCELLED", "This activity is already cancelled.", 409);
  }
  const cancelled = await zonesRepository.withTransaction(async (client) => {
    await repository.lockActivity(client, activityId);
    return repository.cancelActivityRow(client, activityId, userId, parsed.data.reason);
  });
  if (!cancelled) {
    throw new AppError("ACTIVITY_ALREADY_CANCELLED", "This activity is already cancelled.", 409);
  }
  const detail = await getActivityById(userId, activityId);
  if (!detail) throw new NotFoundError("Activity not found.");
  return detail;
}

export interface AttendanceSheet {
  activity: ActivitySummary;
  participants: ActivityParticipantView[];
}

export async function getAttendanceSheet(
  userId: string,
  activityId: string,
): Promise<AttendanceSheet> {
  const visible = await loadVisibleActivity(userId, activityId);
  if (!visible) throw new NotFoundError("Activity not found.");
  if (!visible.isOrganizer) {
    throw new AppError("FORBIDDEN", "Only the host or Zone leaders can view attendance.", 403);
  }
  const rows = await repository.listParticipants(activityId);
  return {
    activity: toSummary(visible.row, true),
    participants: rows.map((participant) => toParticipant(participant, true)),
  };
}

export async function markAttendance(
  userId: string,
  activityId: string,
  rawInput: unknown,
): Promise<{ userId: string; attended: boolean }> {
  const parsed = markAttendanceSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const visible = await loadVisibleActivity(userId, activityId);
  if (!visible) throw new NotFoundError("Activity not found.");
  if (!visible.isOrganizer) {
    throw new AppError("FORBIDDEN", "Only the host or Zone leaders can mark attendance.", 403);
  }
  await zonesRepository.withTransaction(async (client) => {
    const locked = await repository.lockActivity(client, activityId);
    if (!locked || locked.zone_deleted_at) throw new NotFoundError("Activity not found.");
    if (locked.status === "cancelled") {
      throw new AppError("ACTIVITY_CANCELLED", "This activity was cancelled.", 409);
    }
    const rsvp = await repository.getRsvpForUpdate(client, activityId, parsed.data.userId);
    if (rsvp?.status !== "going") {
      throw new AppError("NOT_GOING", "Only people with a going RSVP can be marked.", 422, {
        userId: ["Only people with a going RSVP can be marked."],
      });
    }
    await repository.markAttendanceRow(
      client,
      activityId,
      parsed.data.userId,
      parsed.data.attended,
      userId,
    );
  });
  return { userId: parsed.data.userId, attended: parsed.data.attended };
}

export { ACTIVITY_FORMATS, VENUE_VISIBILITIES };

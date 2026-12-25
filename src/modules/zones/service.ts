import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { env } from "@/lib/env";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { cursorUuid, decodeCursor, encodeCursor } from "@/lib/cursor";
import { normalizeCoarsePoint } from "@/lib/maps/geo";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { buildAssetDeliveryUrl } from "@/lib/storage/urls";
import { getCloudName } from "@/lib/storage";
import { notifyUser } from "@/modules/communication/notifications";
import { screenContentFields } from "@/modules/safety/content-policy";
import { hasBlockBetween, isBlockedEitherWay } from "@/modules/safety/repository";
import { enqueueOutbox, isUniqueViolation, writeAudit } from "@/modules/shared/events";
import {
  canAppointRoles,
  canArchiveZone,
  canChangeMemberRole,
  canConfigureMemberPermissions,
  canCreateActivityInZone,
  canCreateInviteForRole,
  canDeleteZone,
  canEditZone,
  canInviteMembers,
  canLeaveZone,
  canManageJoinRequests,
  canModerateZone,
  canRemoveMember,
  canTransferOwnership,
  canTransferOwnershipTo,
  canViewZone,
  confirmZoneName,
  normalizeMemberPermissions,
  invitableRolesFor,
  resolveJoinAction,
  slugCandidate,
  type JoinAction,
  type MemberPermissions,
  type ZoneRole,
} from "@/modules/zones/policy";
import * as moderationRepository from "@/modules/moderation/repository";
import * as repository from "@/modules/zones/repository";
import type {
  ZoneInviteRecord,
  ZoneInviteWithTokenRecord,
  ZoneRecord,
} from "@/modules/zones/repository";
import {
  confirmZoneNameSchema,
  createZoneSchema,
  inviteCreateSchema,
  joinRequestCreateSchema,
  joinRequestDecisionSchema,
  memberPermissionsSchema,
  transferOwnershipSchema,
  updateZoneSchema,
  zoneListQuerySchema,
  zoneRoleChangeSchema,
  zoneSlugSchema,
  type ZoneLocationInput,
} from "@/modules/zones/schema";
import type {
  CreatedInviteView,
  InvitePreview,
  ZoneDetail,
  ZoneInviteView,
  ZoneJoinRequestView,
  ZoneListResult,
  ZoneManagementData,
  ZonePersonView,
  ZoneRuleView,
  ZoneSummary,
} from "@/modules/zones/types";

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

function coverUrlFor(publicId: string | null): string | null {
  if (!publicId) return null;
  const cloudName = getCloudName();
  return cloudName ? buildAssetDeliveryUrl(cloudName, publicId, 1200, 500) : null;
}

export function toZoneSummary(record: ZoneRecord): ZoneSummary {
  return toSummary(record);
}

function toSummary(record: ZoneRecord): ZoneSummary {
  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    purpose: record.purpose,
    category: record.category,
    visibility: record.visibility,
    joinPolicy: record.joinPolicy,
    scope: record.scope,
    coverUrl: coverUrlFor(record.coverPublicId),
    ownerUsername: record.ownerUsername,
    ownerDisplayName: record.ownerDisplayName,
    areaLabel: record.location?.areaLabel ?? null,
    countryCode: record.location?.countryCode ?? null,
    isOnline: record.location?.isOnline === true,
    latCoarse: record.location?.latCoarse ?? null,
    lngCoarse: record.location?.lngCoarse ?? null,
    memberCount: record.memberCount,
    upcomingActivityCount: record.upcomingActivityCount,
    archived: Boolean(record.archivedAt),
    createdAt: record.createdAt,
    viewerRole: record.viewerRole,
    viewerMuted: record.viewerMuted,
  };
}

function toPerson(member: repository.ZoneMemberRecord): ZonePersonView {
  return {
    userId: member.userId,
    username: member.username,
    displayName: member.displayName,
    image: member.image,
    role: member.role,
    joinedAt: member.joinedAt,
  };
}

function toInviteView(invite: ZoneInviteRecord): ZoneInviteView {
  return {
    id: invite.id,
    role: invite.role,
    createdByDisplayName: invite.createdByDisplayName ?? invite.createdByUsername ?? "Zone member",
    expiresAt: invite.expiresAt,
    revokedAt: invite.revokedAt,
    acceptedAt: invite.acceptedAt,
    declinedAt: invite.declinedAt,
    createdAt: invite.createdAt,
    status: invite.status,
  };
}

function toJoinRequestView(request: repository.JoinRequestRecord): ZoneJoinRequestView {
  return {
    id: request.id,
    userId: request.userId,
    username: request.username,
    displayName: request.displayName,
    image: request.image,
    message: request.message,
    createdAt: request.createdAt,
  };
}

function prepareLocation(
  input: ZoneLocationInput | undefined,
  scope: "local" | "global",
): ZoneLocationInput | null {
  if (!input || scope === "global") return null;
  if (input.isOnline) {
    return {
      isOnline: true,
      areaLabel: input.areaLabel ?? "Online",
      countryCode: input.countryCode,
      lat: undefined,
      lng: undefined,
    };
  }
  const coarse = normalizeCoarsePoint(input.lat as number, input.lng as number);
  return {
    isOnline: false,
    areaLabel: input.areaLabel,
    countryCode: input.countryCode,
    lat: coarse.lat,
    lng: coarse.lng,
  };
}

function assertCleanContent(fields: Record<string, string | string[] | undefined>) {
  const failure = screenContentFields(fields);
  if (failure) {
    throw new AppError("PROHIBITED_CONTENT", failure.message, 422, {
      [failure.field]: [failure.message],
    });
  }
}

function zoneContentFields(input: {
  name?: string;
  purpose?: string;
  description?: string;
  safetyGuidance?: string;
  rules?: Array<{ title: string; body: string }>;
}) {
  return {
    name: input.name,
    purpose: input.purpose,
    description: input.description,
    safetyGuidance: input.safetyGuidance,
    rules: input.rules?.map((rule) => `${rule.title}. ${rule.body}`),
  };
}

function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function parseSlug(rawSlug: string): string {
  const parsed = zoneSlugSchema.safeParse(rawSlug);
  if (!parsed.success) throw new NotFoundError("Zone not found.");
  return parsed.data;
}

async function countActiveActivities(client: PoolClient, zoneId: string): Promise<number> {
  const result = await client.query<{ count: number }>(
    "SELECT COUNT(*)::int AS count FROM activities WHERE zone_id = $1 AND status = 'published' AND end_at > now()",
    [zoneId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function listPublicZones(
  viewerId: string,
  rawQuery: unknown,
): Promise<ZoneListResult> {
  const parsed = zoneListQuerySchema.safeParse(rawQuery);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`discovery:zones:${viewerId}`, RATE_LIMIT_POLICIES.discoveryQuery);
  const decoded = decodeCursor(parsed.data.cursor);
  const cursor =
    decoded && typeof decoded.c === "string" && cursorUuid(decoded.id)
      ? { createdAt: decoded.c, id: decoded.id as string }
      : null;
  const limit = parsed.data.limit;
  const rows = await repository.listPublicZones({
    viewerId,
    q: parsed.data.q,
    category: parsed.data.category,
    cursor,
    limit: limit + 1,
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(toSummary),
    nextCursor: hasMore && last ? encodeCursor({ c: last.createdAt, id: last.id }) : null,
  };
}

export async function listMyZones(
  userId: string,
  cursorRaw?: string | null,
  limit = 12,
): Promise<ZoneListResult> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 20);
  const decoded = decodeCursor(cursorRaw ?? null);
  const cursor =
    decoded && typeof decoded.j === "string" && cursorUuid(decoded.zid)
      ? { joinedAt: decoded.j, zoneId: decoded.zid as string }
      : null;
  const rows = await repository.listMyZones(userId, cursor, safeLimit + 1);
  const hasMore = rows.length > safeLimit;
  const page = hasMore ? rows.slice(0, safeLimit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map((row) => ({ ...toSummary(row), joinedAt: row.joinedAt })),
    nextCursor: hasMore && last ? encodeCursor({ j: last.joinedAt, zid: last.id }) : null,
  };
}

/**
 * Loads a Zone for a viewer with visibility, block and mute checks applied.
 * Returns null when the viewer must see a 404 (deleted, private non-member, blocked).
 */
export async function listActivityHostZones(
  userId: string,
): Promise<Array<{ id: string; name: string; slug: string }>> {
  const rows = await repository.listActivityHostZones(userId);
  return rows
    .filter((row) =>
      canCreateActivityInZone(row.role, normalizeMemberPermissions(row.member_permissions)),
    )
    .map((row) => ({ id: row.id, name: row.name, slug: row.slug }));
}

export async function getZoneBySlug(viewerId: string, rawSlug: string): Promise<ZoneDetail | null> {
  let slug: string;
  try {
    slug = parseSlug(rawSlug);
  } catch {
    return null;
  }
  const row = await repository.findZoneRowBySlug(slug);
  if (!row || row.deleted_at) return null;

  const membership = await repository.getMembership(row.id, viewerId);
  const role = membership?.role ?? null;
  if (
    !canViewZone({
      visibility: row.visibility,
      archived: Boolean(row.archived_at),
      viewerRole: role,
    })
  ) {
    return null;
  }
  if (row.owner_id !== viewerId && (await hasBlockBetween(viewerId, row.owner_id))) {
    return null;
  }
  const canManageRequests = canManageJoinRequests(role);
  const [muted, pending, rules, roleHolders, joinRequestRows] = await Promise.all([
    repository.isZoneMuted(viewerId, row.id),
    repository.findPendingJoinRequest(row.id, viewerId),
    repository.listZoneRules(row.id),
    repository.listZoneRoleHolders(row.id),
    canManageRequests ? repository.listJoinRequests(row.id) : Promise.resolve([]),
  ]);
  const record = await repository.mapZoneRow(row, { role, muted });

  let members: ZonePersonView[] | null = null;
  if (role) {
    const memberRows = await repository.listZoneMembers(
      row.id,
      null,
      Number(row.member_count ?? 0),
    );
    members = memberRows.map(toPerson);
  }

  let joinAction: JoinAction = resolveJoinAction({
    joinPolicy: row.join_policy,
    archived: Boolean(row.archived_at),
    deleted: false,
    isMember: Boolean(membership),
    hasPendingRequest: Boolean(pending),
  });
  // Private Zones are invisible to non-members, so joining only happens via invite.
  if (row.visibility === "private" && !membership) joinAction = "closed";

  const permissions = record.memberPermissions;
  const leave = canLeaveZone(role, 1);

  return {
    ...toSummary(record),
    joinedAt: membership?.joinedAt,
    description: row.description,
    safetyGuidance: row.safety_guidance,
    ownerId: row.owner_id,
    owner: {
      userId: row.owner_id,
      username: row.owner_username,
      displayName: row.owner_display_name ?? row.owner_username ?? "Zone owner",
      image: row.owner_image,
    },
    rules: rules.map<ZoneRuleView>((rule) => ({
      id: rule.id,
      title: rule.title,
      body: rule.body,
      position: rule.position,
    })),
    roleHolders: roleHolders.map(toPerson),
    members,
    memberPermissions: permissions,
    archivedAt: record.archivedAt,
    updatedAt: record.updatedAt,
    viewerPendingRequest: pending
      ? { id: pending.id, message: pending.message, createdAt: pending.createdAt }
      : null,
    joinRequests: joinRequestRows.map(toJoinRequestView),
    joinAction,
    viewerCanEdit: canEditZone(role),
    viewerCanModerate: canModerateZone(role),
    viewerCanCreateActivity: canCreateActivityInZone(role, permissions),
    viewerCanConfigurePermissions: canConfigureMemberPermissions(role),
    viewerCanManageRoles: canAppointRoles(role),
    viewerCanInvite: canInviteMembers(role, permissions),
    viewerCanTransfer: canTransferOwnership(role),
    viewerCanArchive: canArchiveZone(role),
    viewerCanLeave: leave.allowed,
  };
}

export async function getZoneManagement(
  viewerId: string,
  rawSlug: string,
): Promise<ZoneManagementData | null> {
  const detail = await getZoneBySlug(viewerId, rawSlug);
  if (!detail) return null;
  const role = detail.viewerRole;
  const permissions = detail.memberPermissions;
  const canManage =
    canEditZone(role) ||
    canManageJoinRequests(role) ||
    canInviteMembers(role, permissions) ||
    canConfigureMemberPermissions(role);
  if (!canManage) return null;

  const [memberRows, inviteRows, requestRows] = await Promise.all([
    repository.listZoneMembers(detail.id, null, 100),
    canInviteMembers(role, permissions) || canManageJoinRequests(role)
      ? repository.listZoneInvites(detail.id)
      : Promise.resolve([]),
    canManageJoinRequests(role) ? repository.listJoinRequests(detail.id) : Promise.resolve([]),
  ]);

  return {
    ...detail,
    members: memberRows.map(toPerson),
    invites: inviteRows.map(toInviteView),
    joinRequests: requestRows.map(toJoinRequestView),
    assignableRoles: ["leader", "moderator", "member"],
    invitableRoles: invitableRolesFor(role, permissions),
  };
}

// ---------------------------------------------------------------------------
// Create / update / lifecycle
// ---------------------------------------------------------------------------

export async function createZone(userId: string, rawInput: unknown): Promise<ZoneDetail> {
  const parsed = createZoneSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  assertCleanContent(zoneContentFields(input));
  await enforceRateLimit(`zone:create:${userId}`, RATE_LIMIT_POLICIES.zoneCreate);

  if (input.coverAssetId) {
    const asset = await repository.findCoverAssetForZone(null, input.coverAssetId, userId);
    if (!asset) {
      throw new AppError(
        "INVALID_INPUT",
        "That cover image is not available. Upload it again.",
        422,
        {
          coverAssetId: ["That cover image is not available. Upload it again."],
        },
      );
    }
  }
  const location = prepareLocation(input.location, input.scope);

  let slug = "";
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = slugCandidate(input.name, attempt);
    try {
      slug = await repository.withTransaction(async (client) => {
        if (await repository.slugExists(candidate, client)) {
          throw new AppError("SLUG_TAKEN", "That Zone address is taken.", 409);
        }
        await repository.insertZone(client, input, candidate, userId, location);
        return candidate;
      });
      break;
    } catch (error) {
      const slugConflict =
        (error instanceof AppError && error.code === "SLUG_TAKEN") ||
        isUniqueViolation(error, "zones_slug_key");
      if (!slugConflict || attempt === 7) {
        if (slugConflict) {
          throw new AppError(
            "SLUG_TAKEN",
            "Could not pick a unique Zone address. Try a different name.",
            409,
          );
        }
        throw error;
      }
    }
  }
  const detail = await getZoneBySlug(userId, slug);
  if (!detail) throw new NotFoundError("Zone not found.");
  return detail;
}

async function requireVisibleZone(viewerId: string, rawSlug: string) {
  const slug = parseSlug(rawSlug);
  const row = await repository.findZoneRowBySlug(slug);
  if (!row || row.deleted_at) throw new NotFoundError("Zone not found.");
  const membership = await repository.getMembership(row.id, viewerId);
  const role = membership?.role ?? null;
  if (
    !canViewZone({
      visibility: row.visibility,
      archived: Boolean(row.archived_at),
      viewerRole: role,
    })
  ) {
    throw new NotFoundError("Zone not found.");
  }
  if (row.owner_id !== viewerId && (await hasBlockBetween(viewerId, row.owner_id))) {
    throw new NotFoundError("Zone not found.");
  }
  const muted = await repository.isZoneMuted(viewerId, row.id);
  const record = await repository.mapZoneRow(row, { role, muted });
  return { row, record, role, membership };
}

export async function updateZone(
  actorId: string,
  rawSlug: string,
  rawInput: unknown,
): Promise<ZoneDetail> {
  const parsed = updateZoneSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  await enforceRateLimit(`zone:update:${actorId}`, RATE_LIMIT_POLICIES.zoneUpdate);
  const { row, record, role } = await requireVisibleZone(actorId, rawSlug);
  if (!canEditZone(role)) {
    throw new AppError("FORBIDDEN", "You do not have permission to edit this Zone.", 403);
  }
  if (row.archived_at) {
    throw new AppError("ZONE_ARCHIVED", "Restore the Zone before editing it.", 409);
  }
  assertCleanContent(zoneContentFields(input));

  if (input.coverAssetId && input.coverAssetId !== row.cover_asset_id) {
    const asset = await repository.findCoverAssetForZone(row.id, input.coverAssetId, actorId);
    if (!asset) {
      throw new AppError(
        "INVALID_INPUT",
        "That cover image is not available. Upload it again.",
        422,
        {
          coverAssetId: ["That cover image is not available. Upload it again."],
        },
      );
    }
  }
  const effectiveScope = input.scope ?? row.scope;
  const nextLocation =
    input.location !== undefined ? prepareLocation(input.location, effectiveScope) : undefined;

  await repository.withTransaction(async (client) => {
    await repository.updateZoneFields(client, row.id, record, input, nextLocation, actorId);
  });

  const detail = await getZoneBySlug(actorId, row.slug);
  if (!detail) throw new NotFoundError("Zone not found.");
  return detail;
}

export async function archiveZone(
  actorId: string,
  rawSlug: string,
  rawInput: unknown,
): Promise<ZoneDetail> {
  const parsed = confirmZoneNameSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const { row, role } = await requireVisibleZone(actorId, rawSlug);
  if (!canArchiveZone(role)) {
    throw new AppError("FORBIDDEN", "Only the Zone owner can archive this Zone.", 403);
  }
  if (!confirmZoneName(parsed.data.confirmText, row.name)) {
    throw new AppError("CONFIRMATION_MISMATCH", "Type the Zone name exactly to confirm.", 422, {
      confirmText: ["Type the Zone name exactly to confirm."],
    });
  }
  if (row.archived_at) {
    throw new AppError("ZONE_ALREADY_ARCHIVED", "This Zone is already archived.", 409);
  }
  await repository.withTransaction(async (client) => {
    await client.query("SELECT id FROM zones WHERE id = $1 FOR UPDATE", [row.id]);
    const active = await countActiveActivities(client, row.id);
    if (active > 0) {
      throw new AppError(
        "ACTIVE_ACTIVITIES",
        `Resolve ${active} upcoming activit${active === 1 ? "y" : "ies"} (cancel them) before archiving this Zone.`,
        409,
      );
    }
    await repository.markZoneArchived(client, row.id, actorId);
  });
  const detail = await getZoneBySlug(actorId, row.slug);
  if (!detail) throw new NotFoundError("Zone not found.");
  return detail;
}

export async function restoreZone(actorId: string, rawSlug: string): Promise<ZoneDetail> {
  const { row, role } = await requireVisibleZone(actorId, rawSlug);
  if (!canArchiveZone(role)) {
    throw new AppError("FORBIDDEN", "Only the Zone owner can restore this Zone.", 403);
  }
  if (!row.archived_at) {
    throw new AppError("ZONE_NOT_ARCHIVED", "This Zone is not archived.", 409);
  }
  await repository.withTransaction(async (client) => {
    await repository.markZoneRestored(client, row.id, actorId);
  });
  const detail = await getZoneBySlug(actorId, row.slug);
  if (!detail) throw new NotFoundError("Zone not found.");
  return detail;
}

export async function deleteZone(
  actorId: string,
  rawSlug: string,
  rawInput: unknown,
): Promise<void> {
  const parsed = confirmZoneNameSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const { row, role } = await requireVisibleZone(actorId, rawSlug);
  if (!canDeleteZone(role)) {
    throw new AppError("FORBIDDEN", "Only the Zone owner can delete this Zone.", 403);
  }
  if (!confirmZoneName(parsed.data.confirmText, row.name)) {
    throw new AppError("CONFIRMATION_MISMATCH", "Type the Zone name exactly to confirm.", 422, {
      confirmText: ["Type the Zone name exactly to confirm."],
    });
  }
  await repository.withTransaction(async (client) => {
    await client.query("SELECT id FROM zones WHERE id = $1 FOR UPDATE", [row.id]);
    const active = await countActiveActivities(client, row.id);
    if (active > 0) {
      throw new AppError(
        "ACTIVE_ACTIVITIES",
        `Resolve ${active} upcoming activit${active === 1 ? "y" : "ies"} (cancel them) before deleting this Zone.`,
        409,
      );
    }
    await repository.markZoneSoftDeleted(client, row.id, actorId);
  });
}

// ---------------------------------------------------------------------------
// Join / leave / join requests
// ---------------------------------------------------------------------------

export interface JoinResult {
  status: "joined" | "pending" | "already_member";
  requestId?: string;
}

export async function joinZone(
  userId: string,
  rawSlug: string,
  rawInput: unknown,
): Promise<JoinResult> {
  const slug = parseSlug(rawSlug);
  const parsed = joinRequestCreateSchema.safeParse(rawInput ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`zone:join:${userId}`, RATE_LIMIT_POLICIES.joinRequest);

  return repository.withTransaction(async (client) => {
    const zone = await repository.lockJoinableZone(client, slug);
    if (!zone || zone.deleted_at) throw new NotFoundError("Zone not found.");

    const existing = await repository.getMembershipForUpdate(client, zone.id, userId);
    const pendingResult = await client.query<{ id: string }>(
      "SELECT id FROM zone_join_requests WHERE zone_id = $1 AND user_id = $2 AND status = 'pending'",
      [zone.id, userId],
    );
    const hasPending = pendingResult.rows.length > 0;
    if (existing) return { status: "already_member" as const };
    if (await moderationRepository.isUserZoneRestricted(userId, zone.id, client)) {
      throw new AppError(
        "ZONE_RESTRICTED",
        "Your participation in this Zone is temporarily restricted.",
        403,
      );
    }

    // Private Zones are invisible to non-members: only invite links grant access.
    if (zone.visibility === "private") throw new NotFoundError("Zone not found.");
    if (await isBlockedEitherWay(client, userId, zone.owner_id)) {
      throw new AppError("FORBIDDEN", "You cannot join this Zone.", 403);
    }

    const action = resolveJoinAction({
      joinPolicy: zone.join_policy,
      archived: Boolean(zone.archived_at),
      deleted: false,
      isMember: false,
      hasPendingRequest: hasPending,
      hasValidInvite: false,
    });
    if (action === "closed") {
      if (zone.archived_at) {
        throw new AppError(
          "ZONE_ARCHIVED",
          "This Zone is archived and is not accepting members.",
          409,
        );
      }
      throw new AppError(
        "INVITE_ONLY",
        "This Zone is invite-only. Ask a member for an invite link.",
        403,
      );
    }
    if (action === "pending") {
      throw new AppError(
        "REQUEST_PENDING",
        "You already have a pending request for this Zone.",
        409,
      );
    }
    if (action === "request") {
      const request = await repository.insertJoinRequest(
        client,
        zone.id,
        userId,
        parsed.data.message ?? null,
      );
      await writeAudit(client, {
        actorUserId: userId,
        action: "zone.join_requested",
        entityType: "zone_join_request",
        entityId: request.id,
        metadata: { zoneId: zone.id },
      });
      const [managerIds, requester] = await Promise.all([
        repository.listZoneManagerIds(client, zone.id),
        repository.findUserIdentityWithClient(client, userId),
      ]);
      const requesterName =
        requester?.displayName?.trim() || requester?.username?.trim() || "A member";
      const requesterHandle = requester?.username ? ` (@${requester.username})` : "";
      const note = parsed.data.message?.trim();
      for (const managerId of managerIds) {
        if (managerId === userId) continue;
        await notifyUser(client, {
          userId: managerId,
          type: "invite",
          title: `New request to join ${zone.name}`.slice(0, 160),
          body: `${requesterName}${requesterHandle} asked to join ${zone.name}.${note ? ` Message: ${note}` : ""}`.slice(
            0,
            2000,
          ),
          linkPath: `/zones/${slug}#join-requests`,
          data: { zoneId: zone.id, requestId: request.id, requesterId: userId },
          email: { subject: `New request to join ${zone.name}`, template: "join_request" },
        });
      }
      return { status: "pending" as const, requestId: request.id };
    }
    const inserted = await repository.upsertMembership(client, zone.id, userId, "member");
    if (inserted.created) {
      await writeAudit(client, {
        actorUserId: userId,
        action: "zone.member_joined",
        entityType: "zone",
        entityId: zone.id,
        metadata: { role: "member", via: "open_join" },
      });
      await enqueueOutbox(client, "zone.member_joined", { zoneId: zone.id, userId });
    }
    return { status: "joined" as const };
  });
}

export async function leaveZone(userId: string, rawSlug: string): Promise<void> {
  const slug = parseSlug(rawSlug);
  await repository.withTransaction(async (client) => {
    const locked = await client.query<{ id: string }>(
      "SELECT id FROM zones WHERE slug = $1 AND deleted_at IS NULL FOR UPDATE",
      [slug],
    );
    const zone = locked.rows[0];
    if (!zone) throw new NotFoundError("Zone not found.");
    const existing = await repository.getMembershipForUpdate(client, zone.id, userId);
    const owners = await client.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM zone_members WHERE zone_id = $1 AND role = 'owner'",
      [zone.id],
    );
    const decision = canLeaveZone(existing?.role ?? null, Number(owners.rows[0]?.count ?? 1));
    if (!decision.allowed) {
      throw new AppError(
        decision.code ?? "FORBIDDEN",
        decision.message ?? "You cannot leave.",
        409,
      );
    }
    await repository.deleteMembership(client, zone.id, userId);
    await writeAudit(client, {
      actorUserId: userId,
      action: "zone.member_left",
      entityType: "zone",
      entityId: zone.id,
      metadata: { role: existing?.role },
    });
    await enqueueOutbox(client, "zone.member_left", { zoneId: zone.id, userId });
  });
}

export async function decideJoinRequest(
  actorId: string,
  rawSlug: string,
  requestId: string,
  rawInput: unknown,
): Promise<{ requestId: string; status: "approved" | "declined" }> {
  const parsed = joinRequestDecisionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const { row, role } = await requireVisibleZone(actorId, rawSlug);
  if (!canManageJoinRequests(role)) {
    throw new AppError("FORBIDDEN", "You cannot manage join requests for this Zone.", 403);
  }
  const result = await repository.withTransaction(async (client) => {
    if (
      parsed.data.decision === "approve" &&
      (await moderationRepository.isJoinRequestUserRestricted(client, requestId, row.id))
    ) {
      throw new AppError(
        "ZONE_RESTRICTED",
        "That member's Zone participation is temporarily restricted.",
        409,
      );
    }
    return repository.decideJoinRequest(client, requestId, row.id, actorId, parsed.data.decision);
  });
  return { requestId: result.requestId, status: result.status };
}

export async function cancelMyJoinRequest(
  userId: string,
  rawSlug: string,
  requestId: string,
): Promise<void> {
  const { row } = await requireVisibleZone(userId, rawSlug);
  await repository.withTransaction(async (client) => {
    const owned = await client.query<{ id: string }>(
      "SELECT id FROM zone_join_requests WHERE id = $1 AND zone_id = $2 AND user_id = $3 AND status = 'pending'",
      [requestId, row.id, userId],
    );
    if (owned.rows.length === 0) throw new NotFoundError("Join request not found.");
    await repository.cancelJoinRequest(client, requestId, userId);
  });
}

// ---------------------------------------------------------------------------
// Members and roles
// ---------------------------------------------------------------------------

export async function changeMemberRole(
  actorId: string,
  rawSlug: string,
  targetUserId: string,
  rawInput: unknown,
): Promise<void> {
  const parsed = zoneRoleChangeSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const { row, role } = await requireVisibleZone(actorId, rawSlug);
  if (!role || !canAppointRoles(role)) {
    throw new AppError("FORBIDDEN", "Only the Zone owner can change roles.", 403);
  }
  await repository.withTransaction(async (client) => {
    const target = await repository.getMembershipForUpdate(client, row.id, targetUserId);
    if (!target) throw new NotFoundError("Member not found.");
    const decision = canChangeMemberRole({
      actorId,
      actorRole: role,
      targetUserId,
      targetRole: target.role,
      nextRole: parsed.data.role,
    });
    if (!decision.allowed) {
      throw new AppError(decision.code, decision.message, decision.status);
    }
    await repository.updateMembershipRole(client, row.id, targetUserId, parsed.data.role);
    await writeAudit(client, {
      actorUserId: actorId,
      action: "zone.role_changed",
      entityType: "zone_member",
      entityId: `${row.id}:${targetUserId}`,
      metadata: { zoneId: row.id, userId: targetUserId, from: target.role, to: parsed.data.role },
    });
    await enqueueOutbox(client, "zone.role_changed", {
      zoneId: row.id,
      userId: targetUserId,
      from: target.role,
      to: parsed.data.role,
    });
  });
}

export async function removeMember(
  actorId: string,
  rawSlug: string,
  targetUserId: string,
): Promise<void> {
  const { row, role } = await requireVisibleZone(actorId, rawSlug);
  await repository.withTransaction(async (client) => {
    const target = await repository.getMembershipForUpdate(client, row.id, targetUserId);
    if (!target) throw new NotFoundError("Member not found.");
    const decision = canRemoveMember({
      actorId,
      actorRole: role,
      targetUserId,
      targetRole: target.role,
    });
    if (!decision.allowed) {
      throw new AppError(decision.code, decision.message, decision.status);
    }
    await repository.deleteMembership(client, row.id, targetUserId);
    await writeAudit(client, {
      actorUserId: actorId,
      action: "zone.member_removed",
      entityType: "zone",
      entityId: row.id,
      metadata: { userId: targetUserId, role: target.role },
    });
    await enqueueOutbox(client, "zone.member_removed", { zoneId: row.id, userId: targetUserId });
  });
}

export async function updateMemberPermissions(
  actorId: string,
  rawSlug: string,
  rawInput: unknown,
): Promise<MemberPermissions> {
  const parsed = memberPermissionsSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const { row, role } = await requireVisibleZone(actorId, rawSlug);
  if (!canConfigureMemberPermissions(role)) {
    throw new AppError("FORBIDDEN", "Only the Zone owner can change member permissions.", 403);
  }
  const permissions: MemberPermissions = {
    canCreateActivities: parsed.data.canCreateActivities,
    canInviteMembers: parsed.data.canInviteMembers,
  };
  await repository.withTransaction(async (client) => {
    await client.query("UPDATE zones SET member_permissions = $2::jsonb WHERE id = $1", [
      row.id,
      JSON.stringify(permissions),
    ]);
    await writeAudit(client, {
      actorUserId: actorId,
      action: "zone.member_permissions_updated",
      entityType: "zone",
      entityId: row.id,
      metadata: { ...permissions },
    });
  });
  return permissions;
}

export async function transferOwnership(
  actorId: string,
  rawSlug: string,
  rawInput: unknown,
): Promise<void> {
  const parsed = transferOwnershipSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const { row, role } = await requireVisibleZone(actorId, rawSlug);
  await repository.withTransaction(async (client) => {
    await client.query("SELECT id FROM zones WHERE id = $1 FOR UPDATE", [row.id]);
    const target = await repository.getMembershipForUpdate(client, row.id, parsed.data.toUserId);
    const decision = canTransferOwnershipTo({
      actorId,
      actorRole: role,
      targetUserId: parsed.data.toUserId,
      targetRole: target?.role ?? null,
      confirmText: parsed.data.confirmText,
      zoneName: row.name,
    });
    if (!decision.allowed) {
      throw new AppError(decision.code, decision.message, decision.status);
    }
    await repository.transferOwnershipRows(client, row.id, actorId, parsed.data.toUserId);
  });
}

// ---------------------------------------------------------------------------
// Invites
// ---------------------------------------------------------------------------

export async function createInvite(
  actorId: string,
  rawSlug: string,
  rawInput: unknown,
): Promise<CreatedInviteView> {
  const parsed = inviteCreateSchema.safeParse(rawInput ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`zone:invite:${actorId}`, RATE_LIMIT_POLICIES.inviteCreate);
  const { row, record, role } = await requireVisibleZone(actorId, rawSlug);
  if (!canCreateInviteForRole(role, record.memberPermissions, parsed.data.role)) {
    throw new AppError("FORBIDDEN", "You cannot create that kind of invite for this Zone.", 403);
  }
  if (row.archived_at) {
    throw new AppError("ZONE_ARCHIVED", "Restore the Zone before inviting people.", 409);
  }
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000);
  const created = await repository.withTransaction(async (client) => {
    const invite = await repository.insertInvite(client, {
      zoneId: row.id,
      tokenHash,
      role: parsed.data.role,
      createdBy: actorId,
      expiresAt,
    });
    await writeAudit(client, {
      actorUserId: actorId,
      action: "zone.invite_created",
      entityType: "zone_invite",
      entityId: invite.id,
      metadata: { zoneId: row.id, role: parsed.data.role, expiresAt: expiresAt.toISOString() },
    });
    return invite;
  });
  const view: ZoneInviteView = {
    id: created.id,
    role: parsed.data.role,
    createdByDisplayName: row.owner_display_name ?? row.owner_username ?? "Zone member",
    expiresAt: expiresAt.toISOString(),
    revokedAt: null,
    acceptedAt: null,
    declinedAt: null,
    createdAt: new Date().toISOString(),
    status: "active",
  };
  return {
    invite: view,
    token,
    url: `${env.APP_URL.replace(/\/$/, "")}/zones/invite/${token}`,
  };
}

export async function listInvites(actorId: string, rawSlug: string): Promise<ZoneInviteView[]> {
  const { row, record, role } = await requireVisibleZone(actorId, rawSlug);
  if (!canInviteMembers(role, record.memberPermissions) && !canManageJoinRequests(role)) {
    throw new AppError("FORBIDDEN", "You cannot view invites for this Zone.", 403);
  }
  const invites = await repository.listZoneInvites(row.id);
  return invites.map(toInviteView);
}

export async function revokeInvite(
  actorId: string,
  rawSlug: string,
  inviteId: string,
): Promise<void> {
  const { row, record, role } = await requireVisibleZone(actorId, rawSlug);
  if (!canInviteMembers(role, record.memberPermissions)) {
    throw new AppError("FORBIDDEN", "You cannot revoke invites for this Zone.", 403);
  }
  await repository.withTransaction(async (client) => {
    const found = await client.query<{ id: string }>(
      "SELECT id FROM zone_invites WHERE id = $1 AND zone_id = $2",
      [inviteId, row.id],
    );
    if (found.rows.length === 0) throw new NotFoundError("Invite not found.");
    await repository.revokeInvite(client, inviteId, row.id, actorId);
  });
}

function resolveInviteUsability(
  invite: ZoneInviteWithTokenRecord,
  viewerId: string,
  blocked: boolean,
): InvitePreview["status"] {
  if (invite.status !== "active") return invite.status;
  if (blocked) return "revoked";
  return "active";
}

export async function previewInvite(
  viewerId: string,
  rawToken: string,
): Promise<InvitePreview | null> {
  if (!rawToken || rawToken.length < 20 || rawToken.length > 128) return null;
  const invite = await repository.findInviteByTokenHash(hashToken(rawToken));
  if (!invite) return null;
  const zoneRow = await repository.findZoneRowById(invite.zoneId);
  if (!zoneRow || zoneRow.deleted_at) return null;

  const blockedCreator =
    invite.createdBy !== viewerId && (await hasBlockBetween(viewerId, invite.createdBy));
  const blockedOwner =
    zoneRow.owner_id !== viewerId && (await hasBlockBetween(viewerId, zoneRow.owner_id));
  const effectiveStatus = resolveInviteUsability(
    invite,
    viewerId,
    invite.createdBy !== viewerId && (blockedCreator || blockedOwner),
  );
  const membership = await repository.getMembership(zoneRow.id, viewerId);
  const alreadyMember = Boolean(membership);

  // Only reveal Zone details for active invites (or to existing members).
  const revealZone = effectiveStatus === "active" || alreadyMember;
  const memberCount = zoneRow.member_count;

  return {
    token: rawToken,
    status: effectiveStatus,
    role: invite.role,
    expiresAt: invite.expiresAt,
    inviterDisplayName: invite.createdByDisplayName ?? invite.createdByUsername ?? "A Zone member",
    alreadyMember,
    zone: revealZone
      ? {
          name: zoneRow.name,
          purpose: zoneRow.purpose,
          visibility: zoneRow.visibility,
          memberCount: Number(memberCount ?? 0),
          category: zoneRow.category,
        }
      : null,
  };
}

export async function acceptInvite(
  viewerId: string,
  rawToken: string,
): Promise<{ slug: string; role: ZoneRole }> {
  if (!rawToken || rawToken.length < 20 || rawToken.length > 128)
    throw new NotFoundError("Invite not found.");
  await enforceRateLimit(`zone:invite_accept:${viewerId}`, RATE_LIMIT_POLICIES.inviteAccept);
  const tokenHash = hashToken(rawToken);
  return repository.withTransaction(async (client) => {
    const invite = await repository.findInviteForUpdate(client, tokenHash);
    if (!invite) throw new NotFoundError("Invite not found.");
    if (invite.status !== "active") {
      const messages: Record<string, string> = {
        expired: "This invite has expired. Ask for a new one.",
        revoked: "This invite was revoked.",
        accepted: "This invite has already been used.",
        declined: "This invite was declined.",
      };
      throw new AppError(
        "INVITE_INACTIVE",
        messages[invite.status] ?? "This invite is no longer active.",
        409,
      );
    }
    const locked = await client.query<{
      id: string;
      slug: string;
      owner_id: string;
      archived_at: Date | string | null;
      deleted_at: Date | string | null;
    }>("SELECT id, slug, owner_id, archived_at, deleted_at FROM zones WHERE id = $1 FOR UPDATE", [
      invite.zoneId,
    ]);
    const zone = locked.rows[0];
    if (!zone || zone.deleted_at) throw new NotFoundError("Invite not found.");
    if (zone.archived_at) {
      throw new AppError(
        "ZONE_ARCHIVED",
        "This Zone is archived and is not accepting members.",
        409,
      );
    }
    if (
      (await isBlockedEitherWay(client, viewerId, invite.createdBy)) ||
      (await isBlockedEitherWay(client, viewerId, zone.owner_id))
    ) {
      throw new AppError("INVITE_INACTIVE", "This invite can't be used.", 403);
    }
    const existing = await repository.getMembershipForUpdate(client, zone.id, viewerId);
    if (existing) {
      await repository.markInviteAccepted(client, invite.id, viewerId);
      return { slug: zone.slug, role: existing.role };
    }
    if (await moderationRepository.isUserZoneRestricted(viewerId, zone.id, client)) {
      throw new AppError(
        "ZONE_RESTRICTED",
        "Your participation in this Zone is temporarily restricted.",
        403,
      );
    }
    const role: ZoneRole = invite.role;
    await repository.upsertMembership(client, zone.id, viewerId, role);
    await repository.markInviteAccepted(client, invite.id, viewerId);
    await writeAudit(client, {
      actorUserId: viewerId,
      action: "zone.invite_accepted",
      entityType: "zone_invite",
      entityId: invite.id,
      metadata: { zoneId: zone.id, role },
    });
    await enqueueOutbox(client, "zone.invite_accepted", {
      zoneId: zone.id,
      userId: viewerId,
      role,
    });
    return { slug: zone.slug, role };
  });
}

export async function declineInvite(viewerId: string, rawToken: string): Promise<void> {
  if (!rawToken || rawToken.length < 20 || rawToken.length > 128)
    throw new NotFoundError("Invite not found.");
  const tokenHash = hashToken(rawToken);
  await repository.withTransaction(async (client) => {
    const invite = await repository.findInviteForUpdate(client, tokenHash);
    if (!invite) throw new NotFoundError("Invite not found.");
    if (invite.status !== "active") {
      throw new AppError("INVITE_INACTIVE", "This invite is no longer active.", 409);
    }
    await repository.markInviteDeclined(client, invite.id, viewerId);
  });
}

import "server-only";
import { performance } from "node:perf_hooks";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { withTransaction } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { cursorIsoDate, cursorUuid, decodeCursor, encodeCursor } from "@/lib/cursor";
import { env } from "@/lib/env";
import type { PlatformRole } from "@/lib/permissions";
import { isUniqueViolation, writeAudit } from "@/modules/shared/events";
import * as policy from "@/modules/moderation/policy";
import * as repository from "@/modules/moderation/repository";
import * as schemas from "@/modules/moderation/schema";
import type {
  AppealCreateInput,
  AppealReviewInput,
  CreateAnnouncementInput,
  CreateBadgeVersionInput,
  CreateCategoryInput,
  CreateQuestTemplateInput,
  ModerationActionInput,
  UpdateAnnouncementInput,
  UpdateCaseInput,
  UpdateCategoryInput,
  UpdateQuestTemplateInput,
  UpsertFeatureFlagInput,
} from "@/modules/moderation/schema";
import type {
  AppealRecord,
  ModerationActionRecord,
  ModerationCaseRecord,
  ModerationTargetInfo,
  PlatformCategoryRecord,
  QuestTemplateRecord,
  AnnouncementRecord,
  BadgeDefinitionRecord,
  FeatureFlagRecord,
  AdminUserRecord,
  AdminContentItem,
  AuditLogRecord,
  AdminCounts,
  CaseQueueItem,
  RateLimitSummary,
} from "@/modules/moderation/repository";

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

function fieldError(field: string, message: string): AppError {
  return new AppError("INVALID_INPUT", message, 422, { [field]: [message] });
}

async function enforceRateLimit(
  key: string,
  limitPolicy: { limit: number; windowSeconds: number },
) {
  const result = await consumeRateLimit(key, limitPolicy.limit, limitPolicy.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

function parseCursor(cursor: string | undefined): {
  createdAt: string | null;
  id: string | null;
} {
  const decoded = decodeCursor(cursor);
  if (!decoded) return { createdAt: null, id: null };
  const createdAt = cursorIsoDate(decoded.c);
  const id = cursorUuid(decoded.id);
  return createdAt && id ? { createdAt, id } : { createdAt: null, id: null };
}

function nextCursorFor(
  page: ReadonlyArray<{ createdAt: string; id: string }>,
  hasMore: boolean,
): string | null {
  const last = page[page.length - 1];
  return hasMore && last ? encodeCursor({ c: last.createdAt, id: last.id }) : null;
}

async function requireModerator(actorId: string): Promise<PlatformRole> {
  const role = (await repository.getPlatformRole(actorId)) ?? "member";
  if (!policy.canModeratePlatform(role)) {
    throw new AppError("FORBIDDEN", "Moderator access required.", 403);
  }
  return role;
}

async function requireAdmin(actorId: string): Promise<PlatformRole> {
  const role = (await repository.getPlatformRole(actorId)) ?? "member";
  if (!policy.isAdminRole(role)) {
    throw new AppError("FORBIDDEN", "Admin access required.", 403);
  }
  return role;
}

// ---------------------------------------------------------------------------
// Case queue and detail
// ---------------------------------------------------------------------------

export interface CaseListResult {
  items: CaseQueueItem[];
  nextCursor: string | null;
}

export async function listCases(actorId: string, rawQuery: unknown): Promise<CaseListResult> {
  await requireModerator(actorId);
  const parsed = schemas.caseListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const cursor = parseCursor(parsed.data.cursor);
  const rows = await repository.listCases({
    status: parsed.data.status,
    priority: parsed.data.priority,
    targetType: parsed.data.targetType,
    q: parsed.data.q,
    cursorCreatedAt: cursor.createdAt,
    cursorId: cursor.id,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  return { items: page, nextCursor: nextCursorFor(page, hasMore) };
}

export interface CaseDetailResult extends CaseQueueItem {
  target: ModerationTargetInfo;
  actions: ModerationActionRecord[];
  appeals: AppealRecord[];
}

export async function getCaseDetail(actorId: string, caseId: string): Promise<CaseDetailResult> {
  await requireModerator(actorId);
  if (!UUID_PATTERN.test(caseId)) throw new NotFoundError("Case not found.");
  const record = await repository.getCaseWithReport(caseId);
  if (!record) throw new NotFoundError("Case not found.");
  const [target, actions, appeals] = await Promise.all([
    repository.resolveModerationTarget(null, record.targetType, record.targetId),
    repository.listCaseActions(caseId),
    repository.listAppealsForCase(caseId),
  ]);
  return { ...record, target, actions, appeals };
}

export async function updateCase(
  actorId: string,
  caseId: string,
  rawInput: unknown,
): Promise<ModerationCaseRecord> {
  await requireModerator(actorId);
  if (!UUID_PATTERN.test(caseId)) throw new NotFoundError("Case not found.");
  const parsed = schemas.updateCaseSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpdateCaseInput = parsed.data;

  return withTransaction(async (client) => {
    const current = await repository.lockCase(client, caseId);
    if (!current) throw new NotFoundError("Case not found.");
    const closing = input.status === "resolved" || input.status === "dismissed";
    const note = input.resolutionNote ?? (closing ? current.resolutionNote : null);
    if (input.resolutionNote !== undefined && input.resolutionNote.length < 3) {
      throw fieldError("resolutionNote", "Use at least 3 characters for a resolution note.");
    }
    if (closing && (!note || note.length < 3)) {
      throw fieldError("resolutionNote", "Add a resolution note before closing this case.");
    }
    const updated = await repository.updateCaseRecord(client, caseId, {
      status: input.status,
      priority: input.priority ?? null,
      resolutionNote: input.resolutionNote ?? null,
    });
    if (!updated) throw new NotFoundError("Case not found.");
    if (current.reportId) {
      const reportStatus =
        input.status === "dismissed" ? "dismissed" : input.status === "open" ? "open" : "reviewed";
      await repository.setReportStatus(client, current.reportId, reportStatus);
    }
    await writeAudit(client, {
      actorUserId: actorId,
      action: "moderation.case_updated",
      entityType: "moderation_case",
      entityId: caseId,
      metadata: {
        fromStatus: current.status,
        toStatus: input.status,
        priority: input.priority ?? current.priority,
        resolutionNote: input.resolutionNote ?? null,
      },
    });
    return updated;
  });
}

// ---------------------------------------------------------------------------
// Moderation actions
// ---------------------------------------------------------------------------

const HIDEABLE_TYPES: ReadonlySet<string> = new Set([
  "activity",
  "problem",
  "post",
  "comment",
  "quest",
  "submission",
  "game_event",
]);

function asIsoDate(value: string | undefined): string | null {
  if (!value) return null;
  return new Date(value).toISOString();
}

async function executeModerationAction(
  actorId: string,
  input: ModerationActionInput,
): Promise<ModerationActionRecord> {
  const actionType = input.actionType;
  await enforceRateLimit(`moderation:action:${actorId}`, RATE_LIMIT_POLICIES.moderationAction);

  const platformRole: PlatformRole = (await repository.getPlatformRole(actorId)) ?? "member";
  if (!policy.canModeratePlatform(platformRole) && !policy.isZoneScopedAction(actionType)) {
    throw new AppError("FORBIDDEN", "Moderator access required.", 403);
  }

  return withTransaction(async (client) => {
    const caseRecord = input.caseId ? await repository.lockCase(client, input.caseId) : null;
    if (input.caseId && !caseRecord) throw new NotFoundError("Case not found.");
    if (caseRecord && input.targetType && input.targetType !== caseRecord.targetType) {
      throw fieldError("targetType", "This target does not match the case.");
    }
    if (caseRecord && input.targetId && input.targetId !== caseRecord.targetId) {
      throw fieldError("targetId", "This target does not match the case.");
    }

    let targetType: policy.ModerationTargetType | null =
      input.targetType ?? caseRecord?.targetType ?? null;
    let targetId: string | null = input.targetId ?? caseRecord?.targetId ?? null;

    let cachedTarget: ModerationTargetInfo | null = null;
    const resolveTarget = async (
      type: policy.ModerationTargetType,
      id: string,
    ): Promise<ModerationTargetInfo> => {
      if (!cachedTarget) {
        const resolved = await repository.resolveModerationTarget(client, type, id);
        if (!resolved.exists) throw new NotFoundError("Target not found.");
        cachedTarget = resolved;
      }
      return cachedTarget;
    };

    const evaluateScope = async (
      zoneId: string | null,
      requestedZoneId: string | null,
    ): Promise<policy.ZoneRole | null> => {
      const actorZoneRole = zoneId ? await repository.getZoneRole(actorId, zoneId, client) : null;
      const allowed = policy.canActOnTarget({
        platformRole,
        actionType,
        targetZoneId: zoneId,
        actorZoneRole,
        requestedZoneId,
      });
      if (!allowed) {
        throw new AppError(
          "FORBIDDEN",
          "You can only take this action within your allowed moderation scope.",
          403,
        );
      }
      return actorZoneRole;
    };

    let finalTargetUserId: string | null = input.targetUserId ?? null;
    let finalZoneId: string | null = input.zoneId ?? null;
    let finalExpiresAt: string | null = asIsoDate(input.expiresAt);
    let metadata: Record<string, unknown> = {};

    const deriveZoneAndUser = async (): Promise<{
      zoneId: string | null;
      userId: string | null;
    }> => {
      let zoneId = input.zoneId ?? null;
      let userId = input.targetUserId ?? null;
      if (targetType && targetId) {
        if (targetType === "zone") zoneId = zoneId ?? targetId;
        if (targetType === "user") userId = userId ?? targetId;
        if (!zoneId || !userId) {
          const target = await resolveTarget(targetType, targetId);
          if (targetType === "zone") zoneId = targetId;
          else zoneId = zoneId ?? target.zoneId;
          if (targetType !== "user") userId = userId ?? target.ownerId;
        }
      }
      return { zoneId, userId };
    };

    if (actionType === "hide_content" || actionType === "remove_content") {
      if (!targetType || !targetId || !HIDEABLE_TYPES.has(targetType)) {
        throw new AppError(
          "UNSUPPORTED_TARGET",
          "This content type cannot be hidden or removed.",
          422,
        );
      }
      const target = await resolveTarget(targetType, targetId);
      if (input.zoneId && target.zoneId && input.zoneId !== target.zoneId) {
        throw fieldError("zoneId", "The Zone does not match this content.");
      }
      const zoneId = target.zoneId ?? input.zoneId ?? null;
      await evaluateScope(zoneId, input.zoneId ?? null);
      finalTargetUserId = target.ownerId;
      finalZoneId = zoneId;

      let effect = "updated";
      let changed = false;
      if (targetType === "post") {
        const nextStatus = actionType === "hide_content" ? "hidden" : "removed";
        changed = await repository.setPostStatus(client, targetId, nextStatus);
        effect = `post_${nextStatus}`;
      } else if (targetType === "comment") {
        const nextStatus = actionType === "hide_content" ? "hidden" : "removed";
        changed = await repository.setCommentStatus(client, targetId, nextStatus);
        effect = `comment_${nextStatus}`;
      } else if (targetType === "submission") {
        changed = await repository.setSubmissionStatus(client, targetId, "hidden");
        effect = "submission_hidden";
      } else if (targetType === "problem") {
        const nextStatus =
          actionType === "hide_content" ? ("deferred" as const) : ("declined" as const);
        changed = await repository.setProblemStatusForModeration(client, {
          problemId: targetId,
          actorId,
          fromStatus: target.status ?? "submitted",
          toStatus: nextStatus,
          reason: input.reason,
        });
        effect = `problem_${nextStatus}`;
      } else if (targetType === "activity") {
        if (target.status !== "published") {
          throw new AppError("STATE_CONFLICT", "Only published activities can be cancelled.", 409);
        }
        changed = await repository.cancelActivityForModeration(client, {
          activityId: targetId,
          actorId,
          reason: input.reason,
        });
        effect = "activity_cancelled";
      } else if (targetType === "quest") {
        if (target.status === "finalized") {
          throw new AppError(
            "FINALIZED_LOCKED",
            "Finalized quest results cannot be changed here. Use an audited result adjustment.",
            409,
          );
        }
        const nextStatus = actionType === "hide_content" ? "archived" : "cancelled";
        changed = await repository.updateQuestForModeration(client, {
          questId: targetId,
          nextStatus,
          reason: input.reason,
        });
        effect = `quest_${nextStatus}`;
      } else if (targetType === "game_event") {
        if (target.status === "cancelled") {
          throw new AppError("STATE_CONFLICT", "This game event is already cancelled.", 409);
        }
        changed = await repository.cancelGameEventForModeration(client, {
          eventId: targetId,
          reason: input.reason,
        });
        effect = "game_event_cancelled";
      }
      metadata = {
        effect,
        changed,
        previousStatus: target.status,
        targetLabel: target.label,
      };
      if (finalTargetUserId) {
        await repository.insertNotification(client, {
          userId: finalTargetUserId,
          type: "moderation",
          title: actionType === "hide_content" ? "Content hidden" : "Content removed",
          body: `Your ${policy.MODERATION_TARGET_LABELS[targetType]} was ${
            actionType === "hide_content" ? "hidden" : "removed"
          } by moderation. Reason: ${input.reason}`,
          linkPath: "/appeals",
          data: { actionType, targetType, targetId, zoneId, caseId: caseRecord?.id ?? null },
        });
      }
    } else if (actionType === "warn") {
      const { zoneId, userId } = await deriveZoneAndUser();
      if (!userId) throw fieldError("targetUserId", "Pick a member to warn.");
      const targetUser = await repository.findModerationUser(client, userId);
      if (!targetUser || targetUser.deletedAt) throw new NotFoundError("Member not found.");
      if (zoneId && !(await repository.zoneExists(zoneId, client))) {
        throw new NotFoundError("Zone not found.");
      }
      await evaluateScope(zoneId, input.zoneId ?? null);
      await repository.insertNotification(client, {
        userId,
        type: "moderation",
        title: "Moderation warning",
        body: input.reason,
        linkPath: "/appeals",
        data: { actionType, zoneId },
      });
      finalTargetUserId = userId;
      finalZoneId = zoneId;
      if (!targetType) targetType = "user";
      if (!targetId) targetId = userId;
      metadata = { effect: "warning_notified" };
    } else if (actionType === "remove_member") {
      const { zoneId, userId } = await deriveZoneAndUser();
      if (!zoneId) throw fieldError("zoneId", "Pick a Zone.");
      if (!userId) throw fieldError("targetUserId", "Pick a member.");
      if (!(await repository.zoneExists(zoneId, client))) {
        throw new NotFoundError("Zone not found.");
      }
      if (actorId === userId) {
        throw new AppError(
          "SELF_ACTION",
          "You cannot remove yourself. Leave the Zone instead.",
          422,
        );
      }
      const targetRole = await repository.getZoneMembershipForUpdate(client, zoneId, userId);
      if (!targetRole) throw new NotFoundError("Member not found in this Zone.");
      if (targetRole === "owner") {
        throw new AppError(
          "OWNER_PROTECTED",
          "The Zone owner cannot be removed. Transfer ownership first.",
          409,
        );
      }
      const actorZoneRole = await evaluateScope(zoneId, input.zoneId ?? null);
      if (
        !policy.canModeratePlatform(platformRole) &&
        !policy.canZoneRoleRemoveMember(actorZoneRole, targetRole)
      ) {
        throw new AppError("FORBIDDEN", "You cannot remove this member.", 403);
      }
      const removed = await repository.deleteZoneMembershipForModeration(client, zoneId, userId);
      if (!removed) throw new AppError("STATE_CONFLICT", "The member could not be removed.", 409);
      await repository.insertNotification(client, {
        userId,
        type: "moderation",
        title: "Removed from a Zone",
        body: `You were removed from a Zone. Reason: ${input.reason}`,
        linkPath: "/appeals",
        data: { actionType, zoneId },
      });
      finalTargetUserId = userId;
      finalZoneId = zoneId;
      targetType = "user";
      targetId = userId;
      metadata = { effect: "member_removed", previousRole: targetRole };
    } else if (actionType === "restrict_zone") {
      const { zoneId, userId } = await deriveZoneAndUser();
      if (!zoneId) throw fieldError("zoneId", "Pick a Zone.");
      if (!userId) throw fieldError("targetUserId", "Pick a member.");
      if (!input.expiresAt) throw fieldError("expiresAt", "Pick an expiry time.");
      const expires = new Date(input.expiresAt);
      if (!policy.isFutureWithinDays(expires, policy.MAX_ZONE_RESTRICTION_DAYS)) {
        throw fieldError("expiresAt", "Choose a future expiry within 30 days.");
      }
      if (!(await repository.zoneExists(zoneId, client))) {
        throw new NotFoundError("Zone not found.");
      }
      const targetUser = await repository.findModerationUser(client, userId);
      if (!targetUser || targetUser.deletedAt) throw new NotFoundError("Member not found.");
      if (actorId === userId) {
        throw new AppError("SELF_ACTION", "You cannot restrict yourself.", 422);
      }
      await evaluateScope(zoneId, input.zoneId ?? null);
      await repository.insertNotification(client, {
        userId,
        type: "moderation",
        title: "Zone participation restricted",
        body: `You cannot join or RSVP in this Zone until ${expires.toISOString()}. Reason: ${input.reason}`,
        linkPath: "/appeals",
        data: { actionType, zoneId },
      });
      finalTargetUserId = userId;
      finalZoneId = zoneId;
      finalExpiresAt = expires.toISOString();
      targetType = "user";
      targetId = userId;
      metadata = { effect: "zone_restricted" };
    } else if (actionType === "suspend_account") {
      if (!policy.canModeratePlatform(platformRole)) {
        throw new AppError("FORBIDDEN", "Platform moderator access required.", 403);
      }
      let userId = input.targetUserId ?? null;
      if (!userId && targetType && targetId) {
        if (targetType === "user") userId = targetId;
        else {
          const target = await resolveTarget(targetType, targetId);
          userId = target.ownerId;
          finalZoneId = input.zoneId ?? target.zoneId;
        }
      }
      if (!userId) throw fieldError("targetUserId", "Pick a member.");
      if (!input.expiresAt) throw fieldError("expiresAt", "Pick an expiry time.");
      const expires = new Date(input.expiresAt);
      if (!policy.isFutureDate(expires)) throw fieldError("expiresAt", "Choose a future expiry.");
      const targetUser = await repository.findModerationUser(client, userId);
      if (!targetUser || targetUser.deletedAt) throw new NotFoundError("Member not found.");
      const allowed = policy.canSuspendTarget(
        actorId,
        userId,
        platformRole,
        targetUser.platformRole,
      );
      if (!allowed.allowed) throw new AppError("FORBIDDEN", allowed.message, 403);
      const updated = await repository.setUserSuspended(client, userId, expires.toISOString());
      if (!updated) throw new NotFoundError("Member not found.");
      await repository.insertNotification(client, {
        userId,
        type: "moderation",
        title: "Account suspended",
        body: `Your account is suspended until ${expires.toISOString()}. Reason: ${input.reason}`,
        linkPath: "/appeals",
        data: { actionType, expiresAt: expires.toISOString() },
      });
      finalTargetUserId = userId;
      finalExpiresAt = expires.toISOString();
      metadata = { effect: "account_suspended" };
    } else if (actionType === "restrict_discovery") {
      if (!policy.canModeratePlatform(platformRole)) {
        throw new AppError("FORBIDDEN", "Platform moderator access required.", 403);
      }
      let userId = input.targetUserId ?? null;
      if (!userId && targetType && targetId) {
        if (targetType === "user") userId = targetId;
        else {
          const target = await resolveTarget(targetType, targetId);
          userId = target.ownerId;
          finalZoneId = input.zoneId ?? target.zoneId;
        }
      }
      if (!userId) throw fieldError("targetUserId", "Pick a member.");
      if (!input.expiresAt) throw fieldError("expiresAt", "Pick an expiry time.");
      const expires = new Date(input.expiresAt);
      if (!policy.isFutureDate(expires)) throw fieldError("expiresAt", "Choose a future expiry.");
      const targetUser = await repository.findModerationUser(client, userId);
      if (!targetUser || targetUser.deletedAt) throw new NotFoundError("Member not found.");
      if (actorId === userId) {
        throw new AppError("SELF_ACTION", "You cannot restrict yourself.", 422);
      }
      const updated = await repository.setUserDiscoveryRestricted(
        client,
        userId,
        expires.toISOString(),
      );
      if (!updated) throw new NotFoundError("Member not found.");
      await repository.insertNotification(client, {
        userId,
        type: "moderation",
        title: "Discovery restricted",
        body: `Your profile is hidden from discovery until ${expires.toISOString()}. Reason: ${input.reason}`,
        linkPath: "/appeals",
        data: { actionType, expiresAt: expires.toISOString() },
      });
      finalTargetUserId = userId;
      finalExpiresAt = expires.toISOString();
      metadata = { effect: "discovery_restricted" };
    } else if (actionType === "escalate") {
      if (!policy.canModeratePlatform(platformRole)) {
        throw new AppError("FORBIDDEN", "Platform moderator access required.", 403);
      }
      if (!caseRecord) throw fieldError("caseId", "Escalation needs a moderation case.");
      await repository.setCasePriority(client, caseRecord.id, "urgent");
      const target = await repository.resolveModerationTarget(
        client,
        caseRecord.targetType,
        caseRecord.targetId,
      );
      if (target.exists) {
        finalTargetUserId = input.targetUserId ?? target.ownerId;
        finalZoneId = input.zoneId ?? target.zoneId;
      }
      metadata = { effect: "case_escalated", previousPriority: caseRecord.priority };
    } else if (actionType === "dismiss") {
      if (!caseRecord) throw fieldError("caseId", "Dismissing needs a moderation case.");
      const updated = await repository.updateCaseRecord(client, caseRecord.id, {
        status: "dismissed",
        priority: null,
        resolutionNote: input.reason,
      });
      if (!updated) throw new NotFoundError("Case not found.");
      if (caseRecord.reportId) {
        await repository.setReportStatus(client, caseRecord.reportId, "dismissed");
      }
      finalTargetUserId = input.targetUserId ?? null;
      metadata = { effect: "case_dismissed" };
    } else if (actionType === "note") {
      if (targetType && targetId) {
        const target = await resolveTarget(targetType, targetId);
        finalTargetUserId = input.targetUserId ?? target.ownerId;
        finalZoneId = input.zoneId ?? target.zoneId;
        await evaluateScope(finalZoneId, input.zoneId ?? null);
      } else {
        if (!policy.canModeratePlatform(platformRole)) {
          throw new AppError("FORBIDDEN", "Moderator access required.", 403);
        }
        finalTargetUserId = input.targetUserId ?? null;
        finalZoneId = input.zoneId ?? null;
      }
      metadata = { effect: "internal_note" };
    }

    const action = await repository.insertModerationAction(client, {
      caseId: caseRecord?.id ?? null,
      actorId,
      actionType,
      targetUserId: finalTargetUserId,
      targetType: targetType ?? null,
      targetId: targetId ?? null,
      zoneId: finalZoneId,
      reason: input.reason,
      expiresAt: finalExpiresAt,
      metadata,
    });

    await writeAudit(client, {
      actorUserId: actorId,
      action: `moderation.${actionType}`,
      entityType: "moderation_action",
      entityId: action.id,
      metadata: {
        caseId: caseRecord?.id ?? null,
        targetUserId: finalTargetUserId,
        targetType,
        targetId,
        zoneId: finalZoneId,
        expiresAt: finalExpiresAt,
        reason: input.reason,
        ...metadata,
      },
    });

    return action;
  });
}

export async function performModerationAction(
  actorId: string,
  rawInput: unknown,
): Promise<ModerationActionRecord> {
  const parsed = schemas.moderationActionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  return executeModerationAction(actorId, parsed.data);
}

export async function performCaseAction(
  actorId: string,
  caseId: string,
  rawInput: unknown,
): Promise<ModerationActionRecord> {
  if (!UUID_PATTERN.test(caseId)) throw new NotFoundError("Case not found.");
  const parsed = schemas.moderationActionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  return executeModerationAction(actorId, { ...parsed.data, caseId });
}

// ---------------------------------------------------------------------------
// Appeals
// ---------------------------------------------------------------------------

export async function createAppeal(userId: string, rawInput: unknown): Promise<AppealRecord> {
  const parsed = schemas.appealCreateSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: AppealCreateInput = parsed.data;
  await enforceRateLimit(`appeal:create:${userId}`, RATE_LIMIT_POLICIES.appealCreate);

  try {
    return await withTransaction(async (client) => {
      const action = await repository.findActionById(input.actionId, client);
      if (!action || action.targetUserId !== userId) {
        throw new NotFoundError("Moderation action not found.");
      }
      if (!policy.isAppealableAction(action.actionType)) {
        throw new AppError("NOT_APPEALABLE", "That moderation action cannot be appealed.", 422);
      }
      const appealId = await repository.insertAppeal(client, {
        actionId: action.id,
        userId,
        caseId: action.caseId,
        reason: input.reason,
      });
      await writeAudit(client, {
        actorUserId: userId,
        action: "appeal.created",
        entityType: "appeal",
        entityId: appealId,
        metadata: { actionId: action.id, caseId: action.caseId },
      });
      const appeal = await repository.getAppealDetail(appealId, client);
      if (!appeal) throw new NotFoundError("Appeal not found.");
      return appeal;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("APPEAL_EXISTS", "You already have an open appeal for this action.", 409);
    }
    throw error;
  }
}

export async function listOwnAppeals(userId: string): Promise<AppealRecord[]> {
  return repository.listOwnAppeals(userId);
}

export async function listOwnModerationActions(
  userId: string,
): Promise<repository.OwnModerationActionRecord[]> {
  return repository.listOwnModerationActions(userId);
}

export interface AppealListResult {
  items: AppealRecord[];
  nextCursor: string | null;
}

export async function listAppeals(actorId: string, rawQuery: unknown): Promise<AppealListResult> {
  await requireModerator(actorId);
  const parsed = schemas.appealListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const cursor = parseCursor(parsed.data.cursor);
  const rows = await repository.listAppeals({
    status: parsed.data.status,
    q: parsed.data.q,
    cursorCreatedAt: cursor.createdAt,
    cursorId: cursor.id,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  return { items: page, nextCursor: nextCursorFor(page, hasMore) };
}

export async function getAppealDetail(actorId: string, appealId: string): Promise<AppealRecord> {
  await requireModerator(actorId);
  if (!UUID_PATTERN.test(appealId)) throw new NotFoundError("Appeal not found.");
  const appeal = await repository.getAppealDetail(appealId);
  if (!appeal) throw new NotFoundError("Appeal not found.");
  return appeal;
}

export async function reviewAppeal(
  actorId: string,
  appealId: string,
  rawInput: unknown,
): Promise<AppealRecord> {
  await requireModerator(actorId);
  if (!UUID_PATTERN.test(appealId)) throw new NotFoundError("Appeal not found.");
  const parsed = schemas.appealReviewSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: AppealReviewInput = parsed.data;
  await enforceRateLimit(`moderation:action:${actorId}`, RATE_LIMIT_POLICIES.moderationAction);

  const resolved = await withTransaction(async (client) => {
    const locked = await repository.lockAppeal(client, appealId);
    if (!locked) throw new NotFoundError("Appeal not found.");
    if (policy.isFinalAppealStatus(locked.status)) {
      throw new AppError("APPEAL_CLOSED", "This appeal is already closed.", 409);
    }
    if (!policy.canReviewAppeal(actorId, locked.userId)) {
      throw new AppError("FORBIDDEN", "You cannot review your own appeal.", 403);
    }
    const final = policy.isFinalAppealStatus(input.status);
    if (final && (!input.resolutionNote || input.resolutionNote.length < 3)) {
      throw fieldError("resolutionNote", "Add a resolution note before closing this appeal.");
    }
    const action = await repository.findActionById(locked.actionId, client);
    if (!action) throw new NotFoundError("Moderation action not found.");

    await repository.updateAppealRecord(client, {
      id: locked.id,
      status: input.status,
      reviewerId: actorId,
      resolutionNote: input.resolutionNote ?? null,
      resolved: final,
    });

    const reversal: Record<string, unknown> = {};
    if (input.status === "overturned") {
      if (
        action.actionType === "suspend_account" &&
        !(await repository.hasOtherActiveAction(
          client,
          locked.userId,
          "suspend_account",
          action.id,
        ))
      ) {
        await repository.clearUserSuspension(client, locked.userId);
        reversal.suspensionCleared = true;
      }
      if (
        action.actionType === "restrict_discovery" &&
        !(await repository.hasOtherActiveAction(
          client,
          locked.userId,
          "restrict_discovery",
          action.id,
        ))
      ) {
        await repository.clearUserDiscoveryRestriction(client, locked.userId);
        reversal.discoveryCleared = true;
      }
    }

    await repository.insertNotification(client, {
      userId: locked.userId,
      type: "appeal",
      title: "Appeal updated",
      body: input.resolutionNote
        ? `Your appeal was marked ${input.status}: ${input.resolutionNote}`
        : `Your appeal was marked ${input.status}.`,
      linkPath: "/appeals",
      data: { appealId: locked.id, status: input.status },
    });

    await writeAudit(client, {
      actorUserId: actorId,
      action: "appeal.reviewed",
      entityType: "appeal",
      entityId: locked.id,
      metadata: {
        status: input.status,
        actionId: locked.actionId,
        actionType: action.actionType,
        resolutionNote: input.resolutionNote ?? null,
        ...reversal,
      },
    });

    const updated = await repository.getAppealDetail(locked.id, client);
    if (!updated) throw new NotFoundError("Appeal not found.");
    return updated;
  });

  return resolved;
}

// ---------------------------------------------------------------------------
// Admin lookups, audit and health
// ---------------------------------------------------------------------------

export interface AdminUserListResult {
  items: AdminUserRecord[];
  nextCursor: string | null;
}

export async function listAdminUsers(
  actorId: string,
  rawQuery: unknown,
): Promise<AdminUserListResult> {
  await requireModerator(actorId);
  const parsed = schemas.adminUserListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const cursor = parseCursor(parsed.data.cursor);
  const rows = await repository.listAdminUsers({
    q: parsed.data.q,
    role: parsed.data.role,
    cursorCreatedAt: cursor.createdAt,
    cursorId: cursor.id,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  return {
    items: page,
    nextCursor: nextCursorFor(
      page.map((item) => ({ createdAt: item.createdAt, id: item.id })),
      hasMore,
    ),
  };
}

export interface AdminContentListResult {
  items: AdminContentItem[];
  type: schemas.AdminContentType;
  nextCursor: string | null;
}

export async function listAdminContent(
  actorId: string,
  rawQuery: unknown,
): Promise<AdminContentListResult> {
  await requireModerator(actorId);
  const parsed = schemas.adminContentQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const type = parsed.data.type ?? "post";
  const cursor = parseCursor(parsed.data.cursor);
  const rows = await repository.listAdminContent({
    type,
    q: parsed.data.q ?? null,
    cursorCreatedAt: cursor.createdAt,
    cursorId: cursor.id,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const items = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  return {
    items,
    type,
    nextCursor: nextCursorFor(
      items.map((item) => ({ createdAt: item.createdAt, id: item.id })),
      hasMore,
    ),
  };
}

export interface AuditListResult {
  items: AuditLogRecord[];
  nextCursor: string | null;
}

export async function listAuditLogs(actorId: string, rawQuery: unknown): Promise<AuditListResult> {
  await requireModerator(actorId);
  const parsed = schemas.adminAuditQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const cursor = parseCursor(parsed.data.cursor);
  const rows = await repository.listAuditLogs({
    entityType: parsed.data.entityType,
    action: parsed.data.action,
    actor: parsed.data.actor,
    cursorCreatedAt: cursor.createdAt,
    cursorId: cursor.id,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  return { items: page, nextCursor: nextCursorFor(page, hasMore) };
}

export interface AdminOverviewResult {
  counts: AdminCounts;
  recentActions: ModerationActionRecord[];
}

export async function getAdminOverview(actorId: string): Promise<AdminOverviewResult> {
  await requireModerator(actorId);
  const [counts, recentActions] = await Promise.all([
    repository.getAdminCounts(),
    repository.listRecentActions(8),
  ]);
  return { counts, recentActions };
}

export interface AdminHealthResult {
  checkedAt: string;
  database: { ok: boolean; latencyMs: number | null };
  outbox: Record<string, number>;
  rateLimits: RateLimitSummary;
  counts: AdminCounts;
  env: Record<string, boolean>;
}

const EMPTY_COUNTS: AdminCounts = {
  openCases: 0,
  urgentCases: 0,
  openAppeals: 0,
  totalUsers: 0,
  totalZones: 0,
  activeSuspensions: 0,
  activeDiscoveryRestrictions: 0,
  reportsLast24h: 0,
  actionsLast24h: 0,
};

export async function getAdminHealth(actorId: string): Promise<AdminHealthResult> {
  await requireModerator(actorId);
  let dbOk = true;
  let latencyMs: number | null = null;
  const started = performance.now();
  try {
    await repository.pingDatabase();
    latencyMs = Math.round((performance.now() - started) * 100) / 100;
  } catch {
    dbOk = false;
  }

  const envSummary: Record<string, boolean> = {
    googleAuth: Boolean(env.AUTH_GOOGLE_CLIENT_ID && env.AUTH_GOOGLE_CLIENT_SECRET),
    cloudinary: Boolean(
      env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
    ),
    resend: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM),
    geocoding: Boolean(env.GEOCODING_API_KEY),
    sentry: Boolean(env.SENTRY_DSN),
    peopleRadar: env.FEATURE_PEOPLE_RADAR,
    realtimeChat: env.FEATURE_REALTIME_CHAT,
  };

  if (!dbOk) {
    return {
      checkedAt: new Date().toISOString(),
      database: { ok: false, latencyMs },
      outbox: { pending: 0, processing: 0, done: 0, failed: 0 },
      rateLimits: { total: 0, last24h: 0, byPolicyLast24h: [] },
      counts: EMPTY_COUNTS,
      env: envSummary,
    };
  }

  const [counts, outbox, rateLimits] = await Promise.all([
    repository.getAdminCounts(),
    repository.getOutboxCounts(),
    repository.getRateLimitSummary(),
  ]);

  return {
    checkedAt: new Date().toISOString(),
    database: { ok: true, latencyMs },
    outbox,
    rateLimits,
    counts,
    env: envSummary,
  };
}

// ---------------------------------------------------------------------------
// Admin configuration
// ---------------------------------------------------------------------------

export interface AdminConfigResult {
  categories: PlatformCategoryRecord[];
  badges: BadgeDefinitionRecord[];
  templates: QuestTemplateRecord[];
  flags: FeatureFlagRecord[];
  announcements: AnnouncementRecord[];
}

export async function listActiveAnnouncements(): Promise<AnnouncementRecord[]> {
  return repository.listActiveAnnouncements();
}

async function enforceConfigRateLimit(actorId: string): Promise<void> {
  await enforceRateLimit(`admin:config:${actorId}`, RATE_LIMIT_POLICIES.adminConfig);
}

export async function getAdminConfig(actorId: string): Promise<AdminConfigResult> {
  await requireAdmin(actorId);
  const [categories, badges, templates, flags, announcements] = await Promise.all([
    repository.listCategories(),
    repository.listBadges(),
    repository.listQuestTemplates(),
    repository.listFeatureFlags(),
    repository.listAnnouncements(),
  ]);
  return { categories, badges, templates, flags, announcements };
}

export async function createCategory(
  actorId: string,
  rawInput: unknown,
): Promise<PlatformCategoryRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.createCategorySchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: CreateCategoryInput = parsed.data;
  try {
    return await withTransaction(async (client) => {
      const record = await repository.insertCategory(client, {
        kind: input.kind,
        value: input.value,
        label: input.label,
        active: input.active,
        sortOrder: input.sortOrder,
        createdBy: actorId,
      });
      await writeAudit(client, {
        actorUserId: actorId,
        action: "admin.config.category_created",
        entityType: "platform_category",
        entityId: record.id,
        metadata: { kind: record.kind, value: record.value, label: record.label },
      });
      return record;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("CATEGORY_EXISTS", "That category already exists for this kind.", 409);
    }
    throw error;
  }
}

export async function updateCategory(
  actorId: string,
  categoryId: string,
  rawInput: unknown,
): Promise<PlatformCategoryRecord> {
  await requireAdmin(actorId);
  if (!UUID_PATTERN.test(categoryId)) throw new NotFoundError("Category not found.");
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.updateCategorySchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpdateCategoryInput = parsed.data;
  return withTransaction(async (client) => {
    const existing = await repository.findCategoryById(categoryId);
    if (!existing) throw new NotFoundError("Category not found.");
    const updated = await repository.updateCategoryRecord(client, categoryId, {
      kind: existing.kind,
      value: existing.value,
      label: input.label ?? existing.label,
      active: input.active ?? existing.active,
      sortOrder: input.sortOrder ?? existing.sortOrder,
    });
    if (!updated) throw new NotFoundError("Category not found.");
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.category_updated",
      entityType: "platform_category",
      entityId: categoryId,
      metadata: {
        label: updated.label,
        active: updated.active,
        sortOrder: updated.sortOrder,
      },
    });
    return updated;
  });
}

export async function createBadgeVersion(
  actorId: string,
  rawInput: unknown,
): Promise<BadgeDefinitionRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.createBadgeVersionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: CreateBadgeVersionInput = parsed.data;
  return withTransaction(async (client) => {
    const record = await repository.insertBadgeVersion(client, {
      key: input.key,
      name: input.name,
      description: input.description,
      criteria: input.criteria,
      evidenceRequired: input.evidenceRequired,
      createdBy: actorId,
    });
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.badge_version_created",
      entityType: "badge_definition",
      entityId: record.id,
      metadata: { key: record.key, version: record.version, name: record.name },
    });
    return record;
  });
}

export async function toggleBadge(
  actorId: string,
  badgeId: string,
  rawInput: unknown,
): Promise<BadgeDefinitionRecord> {
  await requireAdmin(actorId);
  if (!UUID_PATTERN.test(badgeId)) throw new NotFoundError("Badge not found.");
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.toggleBadgeSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  return withTransaction(async (client) => {
    const existing = await repository.findBadgeById(badgeId);
    if (!existing) throw new NotFoundError("Badge not found.");
    const updated = await repository.setBadgeActive(client, badgeId, parsed.data.active);
    if (!updated) throw new NotFoundError("Badge not found.");
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.badge_toggled",
      entityType: "badge_definition",
      entityId: badgeId,
      metadata: { key: updated.key, version: updated.version, active: updated.active },
    });
    return updated;
  });
}

export async function createQuestTemplate(
  actorId: string,
  rawInput: unknown,
): Promise<QuestTemplateRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.createQuestTemplateSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: CreateQuestTemplateInput = parsed.data;
  try {
    return await withTransaction(async (client) => {
      const record = await repository.insertQuestTemplate(client, {
        key: input.key,
        title: input.title,
        description: input.description,
        defaults: input.defaults,
        active: input.active,
        createdBy: actorId,
      });
      await writeAudit(client, {
        actorUserId: actorId,
        action: "admin.config.quest_template_created",
        entityType: "platform_quest_template",
        entityId: record.id,
        metadata: { key: record.key, title: record.title },
      });
      return record;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("TEMPLATE_EXISTS", "A quest template with that key exists.", 409);
    }
    throw error;
  }
}

export async function updateQuestTemplate(
  actorId: string,
  templateId: string,
  rawInput: unknown,
): Promise<QuestTemplateRecord> {
  await requireAdmin(actorId);
  if (!UUID_PATTERN.test(templateId)) throw new NotFoundError("Quest template not found.");
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.updateQuestTemplateSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpdateQuestTemplateInput = parsed.data;
  return withTransaction(async (client) => {
    const existing = await repository.findQuestTemplateById(templateId);
    if (!existing) throw new NotFoundError("Quest template not found.");
    const updated = await repository.updateQuestTemplateRecord(client, templateId, {
      title: input.title ?? existing.title,
      description: input.description ?? existing.description,
      defaults: input.defaults ?? existing.defaults,
      active: input.active ?? existing.active,
    });
    if (!updated) throw new NotFoundError("Quest template not found.");
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.quest_template_updated",
      entityType: "platform_quest_template",
      entityId: templateId,
      metadata: { title: updated.title, active: updated.active },
    });
    return updated;
  });
}

export async function upsertFeatureFlag(
  actorId: string,
  rawInput: unknown,
): Promise<FeatureFlagRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.upsertFeatureFlagSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpsertFeatureFlagInput = parsed.data;
  return withTransaction(async (client) => {
    const record = await repository.upsertFeatureFlagRecord(client, {
      key: input.key,
      enabled: input.enabled,
      description: input.description,
      updatedBy: actorId,
    });
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.feature_flag_updated",
      entityType: "feature_flag",
      entityId: input.key,
      metadata: { key: input.key, enabled: input.enabled },
    });
    return record;
  });
}

function validateAnnouncementWindow(startsAt: string | null, endsAt: string | null): void {
  if (!startsAt || !endsAt) return;
  if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
    throw fieldError("endsAt", "End time must be after the start time.");
  }
}

export async function createAnnouncement(
  actorId: string,
  rawInput: unknown,
): Promise<AnnouncementRecord> {
  await requireAdmin(actorId);
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.createAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: CreateAnnouncementInput = parsed.data;
  const startsAt = input.startsAt ?? null;
  const endsAt = input.endsAt ?? null;
  validateAnnouncementWindow(startsAt, endsAt);
  return withTransaction(async (client) => {
    const record = await repository.insertAnnouncement(client, {
      body: input.body,
      tone: input.tone,
      active: input.active,
      startsAt,
      endsAt,
      createdBy: actorId,
    });
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.announcement_created",
      entityType: "announcement",
      entityId: record.id,
      metadata: { tone: record.tone, active: record.active },
    });
    return record;
  });
}

export async function updateAnnouncement(
  actorId: string,
  announcementId: string,
  rawInput: unknown,
): Promise<AnnouncementRecord> {
  await requireAdmin(actorId);
  if (!UUID_PATTERN.test(announcementId)) throw new NotFoundError("Announcement not found.");
  await enforceConfigRateLimit(actorId);
  const parsed = schemas.updateAnnouncementSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input: UpdateAnnouncementInput = parsed.data;
  return withTransaction(async (client) => {
    const existing = await repository.findAnnouncementById(announcementId);
    if (!existing) throw new NotFoundError("Announcement not found.");
    const startsAt = input.startsAt === undefined ? existing.startsAt : input.startsAt;
    const endsAt = input.endsAt === undefined ? existing.endsAt : input.endsAt;
    validateAnnouncementWindow(startsAt, endsAt);
    const updated = await repository.updateAnnouncementRecord(client, announcementId, {
      body: input.body ?? existing.body,
      tone: input.tone ?? existing.tone,
      active: input.active ?? existing.active,
      startsAt,
      endsAt,
    });
    if (!updated) throw new NotFoundError("Announcement not found.");
    await writeAudit(client, {
      actorUserId: actorId,
      action: "admin.config.announcement_updated",
      entityType: "announcement",
      entityId: announcementId,
      metadata: { active: updated.active, tone: updated.tone },
    });
    return updated;
  });
}

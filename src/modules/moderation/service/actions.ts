import "server-only";
import { AppError, NotFoundError } from "@/lib/errors";
import { withTransaction } from "@/lib/db";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import type { PlatformRole } from "@/lib/permissions";
import { writeAudit } from "@/modules/shared/events";
import * as policy from "@/modules/moderation/policy";
import * as repository from "@/modules/moderation/repository";
import * as schemas from "@/modules/moderation/schema";
import type { ModerationActionInput } from "@/modules/moderation/schema";
import type { ModerationActionRecord, ModerationTargetInfo } from "@/modules/moderation/repository";
import { UUID_PATTERN, invalidInput, fieldError, enforceRateLimit } from "./shared";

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

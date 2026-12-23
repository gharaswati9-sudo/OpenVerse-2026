import "server-only";
import { AppError, NotFoundError } from "@/lib/errors";
import { withTransaction } from "@/lib/db";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { isUniqueViolation, writeAudit } from "@/modules/shared/events";
import * as policy from "@/modules/moderation/policy";
import * as repository from "@/modules/moderation/repository";
import * as schemas from "@/modules/moderation/schema";
import type { AppealCreateInput, AppealReviewInput } from "@/modules/moderation/schema";
import type { AppealRecord } from "@/modules/moderation/repository";
import {
  UUID_PATTERN,
  invalidInput,
  fieldError,
  enforceRateLimit,
  parseCursor,
  nextCursorFor,
  requireModerator,
} from "./shared";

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

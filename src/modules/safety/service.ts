import "server-only";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { canBlockUser, canSubmitReport } from "@/modules/safety/policy";
import { blockUserSchema, createMuteSchema, createReportSchema } from "@/modules/safety/schema";
import * as repository from "@/modules/safety/repository";
import type { BlockedUserRecord, MuteRecord, ReportRecord } from "@/modules/safety/repository";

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

export async function submitReport(userId: string, rawInput: unknown): Promise<ReportRecord> {
  const parsed = createReportSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`report:create:${userId}`, RATE_LIMIT_POLICIES.reportCreate);

  const target = await repository.resolveReportTarget(
    userId,
    parsed.data.targetType,
    parsed.data.targetId,
  );
  const decision = canSubmitReport({
    reporterId: userId,
    targetType: parsed.data.targetType,
    targetOwnerId: target.ownerId,
    targetVisible: target.visible,
  });
  if (!decision.allowed) {
    throw new AppError(decision.code, decision.message, decision.status);
  }
  const report = await repository.insertReport(userId, parsed.data, target.label);
  if (!report) {
    throw new AppError("ALREADY_REPORTED", "You already have an open report for this.", 409);
  }
  return report;
}

export async function listOwnReports(userId: string): Promise<ReportRecord[]> {
  return repository.listOwnReports(userId);
}

export async function blockUser(
  blockerId: string,
  rawInput: unknown,
): Promise<BlockedUserRecord[]> {
  const parsed = blockUserSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  if (!canBlockUser(blockerId, parsed.data.userId)) {
    throw new AppError("CANNOT_BLOCK_SELF", "You cannot block yourself.", 422, {
      userId: ["You cannot block yourself."],
    });
  }
  await enforceRateLimit(`block:change:${blockerId}`, RATE_LIMIT_POLICIES.blockChange);
  if (!(await repository.userExists(parsed.data.userId))) {
    throw new NotFoundError("Member not found.");
  }
  await repository.insertBlock(blockerId, parsed.data.userId);
  return repository.listBlockedUsers(blockerId);
}

export async function unblockUser(
  blockerId: string,
  blockedUserId: string,
): Promise<BlockedUserRecord[]> {
  await enforceRateLimit(`block:change:${blockerId}`, RATE_LIMIT_POLICIES.blockChange);
  await repository.deleteBlock(blockerId, blockedUserId);
  return repository.listBlockedUsers(blockerId);
}

export async function listBlockedUsers(userId: string): Promise<BlockedUserRecord[]> {
  return repository.listBlockedUsers(userId);
}

export async function muteTarget(userId: string, rawInput: unknown): Promise<MuteRecord[]> {
  const parsed = createMuteSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  if (parsed.data.targetType === "zone") {
    const visible = await repository.zoneVisibleToViewer(parsed.data.zoneId, userId);
    if (!visible) throw new NotFoundError("Zone not found.");
  }
  await repository.insertMute(userId, parsed.data);
  return repository.listMutes(userId);
}

export async function unmuteById(userId: string, muteId: string): Promise<MuteRecord[]> {
  const removed = await repository.deleteMuteById(userId, muteId);
  if (!removed) throw new NotFoundError("Mute not found.");
  return repository.listMutes(userId);
}

export async function unmuteZone(userId: string, zoneId: string): Promise<MuteRecord[]> {
  await repository.deleteZoneMute(userId, zoneId);
  return repository.listMutes(userId);
}

export async function listMutes(userId: string): Promise<MuteRecord[]> {
  return repository.listMutes(userId);
}

export interface SafetyOverview {
  blocked: BlockedUserRecord[];
  mutes: MuteRecord[];
}

export async function getSafetyOverview(userId: string): Promise<SafetyOverview> {
  const [blocked, mutes] = await Promise.all([
    repository.listBlockedUsers(userId),
    repository.listMutes(userId),
  ]);
  return { blocked, mutes };
}

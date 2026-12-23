// Pure safety policy helpers (no DB, no network).

export const REPORT_TARGET_TYPES = [
  "user",
  "zone",
  "activity",
  "problem",
  "post",
  "comment",
  "quest",
  "submission",
  "game_event",
] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_REASONS = [
  "harassment",
  "spam",
  "hate",
  "safety",
  "impersonation",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  harassment: "Harassment or bullying",
  spam: "Spam or misleading",
  hate: "Hateful content",
  safety: "Safety risk or unsafe instructions",
  impersonation: "Impersonation",
  other: "Something else",
};

export const MUTE_TARGET_TYPES = ["zone", "category"] as const;
export type MuteTargetType = (typeof MUTE_TARGET_TYPES)[number];

export interface ReportPolicyInput {
  reporterId: string;
  targetType: ReportTargetType;
  targetOwnerId?: string | null;
  targetVisible: boolean;
}

export type SafetyDecision =
  { allowed: true } | { allowed: false; status: 403 | 404; code: string; message: string };

/**
 * Report intake rules. Invisible targets return 404 (never confirm they exist);
 * reporting yourself is a 403 and is never stored.
 */
export function canSubmitReport(input: ReportPolicyInput): SafetyDecision {
  if (!input.targetVisible) {
    return { allowed: false, status: 404, code: "NOT_FOUND", message: "Not found." };
  }
  if (input.targetType === "user" && input.targetOwnerId === input.reporterId) {
    return {
      allowed: false,
      status: 403,
      code: "CANNOT_REPORT_SELF",
      message: "You cannot report yourself.",
    };
  }
  return { allowed: true };
}

export function canBlockUser(blockerId: string, blockedId: string): boolean {
  return blockerId !== blockedId;
}

export type ModerationCasePriority = "low" | "normal" | "high" | "urgent";

/**
 * Report intake triage priority: threats/safety are urgent, harassment/hate/
 * impersonation are high, everything else starts normal.
 */
export function priorityForReportReason(reason: ReportReason): ModerationCasePriority {
  if (reason === "safety") return "urgent";
  if (reason === "harassment" || reason === "hate" || reason === "impersonation") return "high";
  return "normal";
}

/** True when either user has blocked the other. */
export function areUsersBlocked(
  a: string,
  b: string,
  blocks: ReadonlyArray<{ blockerId: string; blockedId: string }>,
): boolean {
  return blocks.some(
    (block) =>
      (block.blockerId === a && block.blockedId === b) ||
      (block.blockerId === b && block.blockedId === a),
  );
}

/**
 * Blocked users cannot initiate contact with each other: no join requests,
 * invites, RSVPs to each other's activities, or reports targeting each other's
 * private resources (public resources stay reportable).
 */
export function canInitiateContact(
  actorId: string,
  targetUserId: string,
  blockedEitherWay: boolean,
): boolean {
  if (actorId === targetUserId) return true;
  return !blockedEitherWay;
}

export function canViewProfileWhenBlocked(
  viewerId: string | null,
  ownerId: string,
  blockedEitherWay: boolean,
): boolean {
  if (!viewerId) return true;
  if (viewerId === ownerId) return true;
  return !blockedEitherWay;
}

/** Muting a Zone hides it from discovery/feed lists but never blocks direct access. */
export function isZoneHiddenByMute(
  zoneId: string,
  mutedZoneIds: ReadonlySet<string> | readonly string[],
): boolean {
  return Array.isArray(mutedZoneIds)
    ? mutedZoneIds.includes(zoneId)
    : (mutedZoneIds as ReadonlySet<string>).has(zoneId);
}

export function isCategoryHiddenByMute(
  category: string,
  mutedCategories: readonly string[],
): boolean {
  const normalized = category.trim().toLowerCase();
  return mutedCategories.some((item) => item.trim().toLowerCase() === normalized);
}

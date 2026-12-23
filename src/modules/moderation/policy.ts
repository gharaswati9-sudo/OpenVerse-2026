// Pure moderation and admin policy helpers (no DB, no network).

import type { PlatformRole } from "@/lib/permissions";

export const MODERATION_CASE_STATUSES = ["open", "in_review", "resolved", "dismissed"] as const;
export type ModerationCaseStatus = (typeof MODERATION_CASE_STATUSES)[number];

export const MODERATION_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type ModerationPriority = (typeof MODERATION_PRIORITIES)[number];

export const MODERATION_TARGET_TYPES = [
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
export type ModerationTargetType = (typeof MODERATION_TARGET_TYPES)[number];

export const MODERATION_ACTION_TYPES = [
  "hide_content",
  "remove_content",
  "warn",
  "remove_member",
  "restrict_zone",
  "suspend_account",
  "restrict_discovery",
  "escalate",
  "dismiss",
  "note",
] as const;
export type ModerationActionType = (typeof MODERATION_ACTION_TYPES)[number];

export const CONTENT_ACTION_TYPES = ["hide_content", "remove_content"] as const;

export const APPEALABLE_ACTION_TYPES: ReadonlySet<ModerationActionType> = new Set([
  "hide_content",
  "remove_content",
  "warn",
  "remove_member",
  "restrict_zone",
  "suspend_account",
  "restrict_discovery",
]);

export const APPEAL_STATUSES = ["open", "reviewing", "upheld", "overturned", "dismissed"] as const;
export type AppealStatus = (typeof APPEAL_STATUSES)[number];

export const PLATFORM_ONLY_ACTIONS: ReadonlySet<ModerationActionType> = new Set([
  "suspend_account",
  "restrict_discovery",
  "escalate",
]);

/** Actions a Zone-scoped moderator (owner/leader/moderator) may take in their Zone. */
export const ZONE_SCOPED_ACTIONS: ReadonlySet<ModerationActionType> = new Set([
  "hide_content",
  "remove_content",
  "warn",
  "remove_member",
  "restrict_zone",
  "note",
]);

export const MAX_ZONE_RESTRICTION_DAYS = 30;
export const DAY_MS = 86_400_000;

export const MODERATION_CASE_STATUS_LABELS: Record<ModerationCaseStatus, string> = {
  open: "Open",
  in_review: "In review",
  resolved: "Resolved",
  dismissed: "Dismissed",
};

export const MODERATION_PRIORITY_LABELS: Record<ModerationPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export const MODERATION_ACTION_LABELS: Record<ModerationActionType, string> = {
  hide_content: "Hide content",
  remove_content: "Remove content",
  warn: "Warn member",
  remove_member: "Remove from Zone",
  restrict_zone: "Restrict Zone participation",
  suspend_account: "Suspend account",
  restrict_discovery: "Restrict discovery",
  escalate: "Escalate case",
  dismiss: "Dismiss case",
  note: "Add internal note",
};

export const APPEAL_STATUS_LABELS: Record<AppealStatus, string> = {
  open: "Open",
  reviewing: "Reviewing",
  upheld: "Upheld",
  overturned: "Overturned",
  dismissed: "Dismissed",
};

export const MODERATION_TARGET_LABELS: Record<ModerationTargetType, string> = {
  user: "Member",
  zone: "Zone",
  activity: "Activity",
  problem: "Problem",
  post: "Zone post",
  comment: "Comment",
  quest: "Quest",
  submission: "Submission",
  game_event: "Game event",
};

export type ModerationScopeRequirement = "moderator" | "admin";

export function isModeratorRole(role: PlatformRole | null | undefined): boolean {
  return role === "moderator" || role === "admin";
}

export function isAdminRole(role: PlatformRole | null | undefined): boolean {
  return role === "admin";
}

export function canModeratePlatform(role: PlatformRole | null | undefined): boolean {
  return isModeratorRole(role);
}

export function supportsPlatformRole(role: PlatformRole | null | undefined): boolean {
  return isModeratorRole(role);
}

export function isPlatformOnlyAction(actionType: ModerationActionType): boolean {
  return PLATFORM_ONLY_ACTIONS.has(actionType);
}

export function isAppealableAction(actionType: ModerationActionType): boolean {
  return APPEALABLE_ACTION_TYPES.has(actionType);
}

export function isZoneScopedAction(actionType: ModerationActionType): boolean {
  return ZONE_SCOPED_ACTIONS.has(actionType);
}

export type ZoneRole = "owner" | "leader" | "moderator" | "member";

export function canZoneRoleModerate(role: ZoneRole | null | undefined): boolean {
  return role === "owner" || role === "leader" || role === "moderator";
}

/** Whether an actor with a Zone role may remove a member with targetRole. */
export function canZoneRoleRemoveMember(
  actorRole: ZoneRole | null | undefined,
  targetRole: ZoneRole | null | undefined,
): boolean {
  if (!canZoneRoleModerate(actorRole) || !targetRole) return false;
  if (targetRole === "owner") return false;
  if (actorRole === "owner") return true;
  if (actorRole === "leader") return targetRole === "moderator" || targetRole === "member";
  return targetRole === "member";
}

export interface ScopeCheckInput {
  platformRole: PlatformRole;
  actionType: ModerationActionType;
  targetZoneId: string | null;
  actorZoneRole: ZoneRole | null;
  /** Zone supplied in the action request (used for zone-scoped actions). */
  requestedZoneId?: string | null;
}

/**
 * Platform moderators and admins act platform-wide. A member with a Zone role
 * (owner/leader/moderator) can only take Zone-scoped actions in that same Zone.
 */
export function canActOnTarget(input: ScopeCheckInput): boolean {
  if (canModeratePlatform(input.platformRole)) return true;
  if (!isZoneScopedAction(input.actionType)) return false;
  if (!canZoneRoleModerate(input.actorZoneRole)) return false;
  if (!input.targetZoneId) return false;
  if (input.requestedZoneId && input.requestedZoneId !== input.targetZoneId) return false;
  return true;
}

export function isFutureDate(value: Date, now: Date = new Date()): boolean {
  return !Number.isNaN(value.getTime()) && value.getTime() > now.getTime();
}

export function isFutureWithinDays(value: Date, days: number, now: Date = new Date()): boolean {
  if (!isFutureDate(value, now)) return false;
  return value.getTime() <= now.getTime() + days * DAY_MS;
}

export function canReviewAppeal(reviewerId: string, appealUserId: string): boolean {
  return reviewerId !== appealUserId;
}

export function isFinalAppealStatus(status: AppealStatus): boolean {
  return status === "upheld" || status === "overturned" || status === "dismissed";
}

export function canSuspendTarget(
  actorId: string,
  targetId: string,
  actorRole: PlatformRole,
  targetRole: PlatformRole,
): { allowed: true } | { allowed: false; message: string } {
  if (actorId === targetId) {
    return { allowed: false, message: "You cannot apply this action to yourself." };
  }
  if (targetRole === "admin" && actorRole !== "admin") {
    return { allowed: false, message: "Only an admin can sanction another admin." };
  }
  return { allowed: true };
}

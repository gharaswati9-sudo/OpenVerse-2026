import type { ZoneRole, ZoneVisibility } from "@/modules/zones/policy";

export const ZONE_POST_KINDS = ["announcement", "discussion", "update"] as const;
export type ZonePostKind = (typeof ZONE_POST_KINDS)[number];

export const ZONE_POST_KIND_LABELS: Record<ZonePostKind, string> = {
  announcement: "Announcement",
  discussion: "Discussion",
  update: "Update",
};

export const ZONE_POST_STATUSES = ["published", "hidden", "removed"] as const;
export type ZonePostStatus = (typeof ZONE_POST_STATUSES)[number];

export const COMMENT_STATUSES = ["published", "hidden", "removed"] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  "invite",
  "rsvp",
  "quest_deadline",
  "team",
  "review",
  "result",
  "game_event",
  "moderation",
  "system",
  "post",
  "comment",
  "appeal",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_FILTERS = ["all", "unread"] as const;
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];

export type PlatformRole = "member" | "moderator" | "admin";

export function isPlatformAdmin(role: string | null | undefined): boolean {
  return role === "admin";
}

export function canAnnounceInZone(
  role: ZoneRole | null | undefined,
  platformRole: string | null | undefined,
): boolean {
  if (isPlatformAdmin(platformRole)) return true;
  return role === "owner" || role === "leader" || role === "moderator";
}

/** Any Zone member or platform admin can participate when the Zone is open. */
export function canParticipateInZone(
  role: ZoneRole | null | undefined,
  platformRole: string | null | undefined,
): boolean {
  return Boolean(role) || isPlatformAdmin(platformRole);
}

export function canCreatePostKind(input: {
  kind: ZonePostKind;
  role: ZoneRole | null | undefined;
  platformRole: string | null | undefined;
  archived: boolean;
}): boolean {
  if (input.archived) return false;
  if (!canParticipateInZone(input.role, input.platformRole)) return false;
  if (input.kind === "announcement") {
    return canAnnounceInZone(input.role, input.platformRole);
  }
  return true;
}

export function canCommentOnPost(input: {
  role: ZoneRole | null | undefined;
  platformRole: string | null | undefined;
  archived: boolean;
}): boolean {
  if (input.archived) return false;
  return canParticipateInZone(input.role, input.platformRole);
}

/** Zone pages follow link visibility; private content is member-only. */
export function canViewZoneContent(visibility: ZoneVisibility, isMember: boolean): boolean {
  return visibility !== "private" || isMember;
}

export function allowedPostKinds(input: {
  role: ZoneRole | null | undefined;
  platformRole: string | null | undefined;
  archived: boolean;
}): ZonePostKind[] {
  return ZONE_POST_KINDS.filter((kind) =>
    canCreatePostKind({
      kind,
      role: input.role,
      platformRole: input.platformRole,
      archived: input.archived,
    }),
  );
}

export function canRemoveOwnContent(authorId: string, viewerId: string): boolean {
  return authorId === viewerId;
}

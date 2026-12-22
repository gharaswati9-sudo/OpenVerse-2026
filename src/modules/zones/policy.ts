// Pure Zone policy: visibility, join policy, roles and member permissions.
// No DB, no network. Every service and UI gate calls these functions so the
// rules can be unit-tested as a matrix.

export const ZONE_VISIBILITIES = ["public", "unlisted", "private"] as const;
export type ZoneVisibility = (typeof ZONE_VISIBILITIES)[number];

export const ZONE_JOIN_POLICIES = ["open", "request", "invite_only"] as const;
export type ZoneJoinPolicy = (typeof ZONE_JOIN_POLICIES)[number];

export const ZONE_SCOPES = ["local", "global"] as const;
export type ZoneScope = (typeof ZONE_SCOPES)[number];

export const ZONE_ROLES = ["owner", "leader", "moderator", "member"] as const;
export type ZoneRole = (typeof ZONE_ROLES)[number];

export const ASSIGNABLE_ZONE_ROLES = ["leader", "moderator", "member"] as const;
export type AssignableZoneRole = (typeof ASSIGNABLE_ZONE_ROLES)[number];

export const INVITABLE_ZONE_ROLES = ["leader", "moderator", "member"] as const;
export type InvitableZoneRole = (typeof INVITABLE_ZONE_ROLES)[number];

export const ZONE_CATEGORIES = [
  "Technology",
  "Design",
  "Community",
  "Sustainability",
  "Art",
  "Music",
  "Sports",
  "Education",
  "Entrepreneurship",
  "Volunteering",
  "Environment",
  "Civic",
] as const;
export type ZoneCategory = (typeof ZONE_CATEGORIES)[number];

export const ZONE_VISIBILITY_LABELS: Record<ZoneVisibility, string> = {
  public: "Public",
  unlisted: "Unlisted (link only)",
  private: "Private",
};

export const ZONE_JOIN_POLICY_LABELS: Record<ZoneJoinPolicy, string> = {
  open: "Open to join",
  request: "Request to join",
  invite_only: "Invite only",
};

export const ZONE_SCOPE_LABELS: Record<ZoneScope, string> = {
  local: "Local",
  global: "Global / online",
};

export const ZONE_ROLE_LABELS: Record<ZoneRole, string> = {
  owner: "Owner",
  leader: "Leader",
  moderator: "Moderator",
  member: "Member",
};

export const ZONE_VISIBILITY_HINTS: Record<ZoneVisibility, string> = {
  public: "Discoverable in Radar and the Zones list by anyone signed in.",
  unlisted: "Hidden from discovery. Anyone with the link can open it.",
  private: "Only members can open it or see any details. Share an invite link instead.",
};

export const ZONE_JOIN_POLICY_HINTS: Record<ZoneJoinPolicy, string> = {
  open: "Anyone who can see the Zone can join instantly.",
  request: "People ask to join and a moderator, leader or owner approves.",
  invite_only: "Only people with a valid invite link can join.",
};

export interface MemberPermissions {
  canCreateActivities: boolean;
  canInviteMembers: boolean;
}

export const DEFAULT_MEMBER_PERMISSIONS: MemberPermissions = {
  canCreateActivities: false,
  canInviteMembers: false,
};

const VALID_VISIBILITIES = new Set<string>(ZONE_VISIBILITIES);
const VALID_JOIN_POLICIES = new Set<string>(ZONE_JOIN_POLICIES);
const VALID_SCOPES = new Set<string>(ZONE_SCOPES);
const VALID_ROLES = new Set<string>(ZONE_ROLES);

export function isZoneVisibility(value: unknown): value is ZoneVisibility {
  return typeof value === "string" && VALID_VISIBILITIES.has(value);
}

export function isZoneJoinPolicy(value: unknown): value is ZoneJoinPolicy {
  return typeof value === "string" && VALID_JOIN_POLICIES.has(value);
}

export function isZoneScope(value: unknown): value is ZoneScope {
  return typeof value === "string" && VALID_SCOPES.has(value);
}

export function isZoneRole(value: unknown): value is ZoneRole {
  return typeof value === "string" && VALID_ROLES.has(value);
}

export function normalizeMemberPermissions(value: unknown): MemberPermissions {
  if (typeof value !== "object" || value === null) return { ...DEFAULT_MEMBER_PERMISSIONS };
  const record = value as Record<string, unknown>;
  return {
    canCreateActivities: record.canCreateActivities === true,
    canInviteMembers: record.canInviteMembers === true,
  };
}

// ---------------------------------------------------------------------------
// Visibility and discovery
// ---------------------------------------------------------------------------

export interface ZoneVisibilityInput {
  visibility: ZoneVisibility;
  archived?: boolean;
  deleted?: boolean;
  viewerRole?: ZoneRole | null;
}

/** Whether a viewer may open the Zone page and read its details. */
export function canViewZone(input: ZoneVisibilityInput): boolean {
  if (input.deleted) return false;
  if (input.visibility === "private") return Boolean(input.viewerRole);
  return true;
}

/** Whether a Zone may appear in any discovery list/map/API response. */
export function canDiscoverZone(input: {
  visibility: ZoneVisibility;
  archived?: boolean;
  deleted?: boolean;
}): boolean {
  return input.visibility === "public" && !input.archived && !input.deleted;
}

/** Zones that can be shared by link to non-members. Private Zones never are. */
export function isLinkAccessibleZone(visibility: ZoneVisibility): boolean {
  return visibility === "public" || visibility === "unlisted";
}

/** Whether non-members get the public preview (purpose, rules, leaders, count). */
export function canViewMemberDirectory(input: ZoneVisibilityInput): boolean {
  return Boolean(input.viewerRole);
}

// ---------------------------------------------------------------------------
// Join / leave / requests
// ---------------------------------------------------------------------------

export type JoinAction = "already_member" | "join" | "request" | "pending" | "closed";

export interface JoinActionInput {
  joinPolicy: ZoneJoinPolicy;
  archived?: boolean;
  deleted?: boolean;
  isMember: boolean;
  hasPendingRequest: boolean;
  /** True when an invite was already accepted / membership exists. */
  hasValidInvite?: boolean;
}

export function resolveJoinAction(input: JoinActionInput): JoinAction {
  if (input.deleted || input.archived) {
    return input.isMember ? "already_member" : "closed";
  }
  if (input.isMember) return "already_member";
  if (input.joinPolicy === "open") return "join";
  if (input.joinPolicy === "request") return input.hasPendingRequest ? "pending" : "request";
  return input.hasValidInvite ? "join" : "closed";
}

export interface LeaveDecision {
  allowed: boolean;
  code?: string;
  message?: string;
}

/** Last owner cannot leave without transferring ownership or archiving/deleting. */
export function canLeaveZone(role: ZoneRole | null, ownerCount = 1): LeaveDecision {
  if (!role) {
    return { allowed: false, code: "NOT_A_MEMBER", message: "You are not a member of this Zone." };
  }
  if (role === "owner" && ownerCount <= 1) {
    return {
      allowed: false,
      code: "LAST_OWNER",
      message: "Transfer ownership or archive the Zone before leaving.",
    };
  }
  return { allowed: true };
}

// ---------------------------------------------------------------------------
// Role permissions
// ---------------------------------------------------------------------------

/** Edit Zone details, guidelines/rules and location. Owners and leaders. */
export function canEditZone(role: ZoneRole | null | undefined): boolean {
  return role === "owner" || role === "leader";
}

/** Edit Zone details is also allowed to the owner only for member permissions. */
export function canConfigureMemberPermissions(role: ZoneRole | null | undefined): boolean {
  return role === "owner";
}

/** Appoint/remove leaders and moderators, transfer, archive, delete. Owner only. */
export function canAppointRoles(role: ZoneRole | null | undefined): boolean {
  return role === "owner";
}

export function canTransferOwnership(role: ZoneRole | null | undefined): boolean {
  return role === "owner";
}

export function canArchiveZone(role: ZoneRole | null | undefined): boolean {
  return role === "owner";
}

export function canDeleteZone(role: ZoneRole | null | undefined): boolean {
  return role === "owner";
}

/** Review reports and approve/decline join requests inside the Zone. */
export function canModerateZone(role: ZoneRole | null | undefined): boolean {
  return role === "owner" || role === "leader" || role === "moderator";
}

export function canManageJoinRequests(role: ZoneRole | null | undefined): boolean {
  return canModerateZone(role);
}

/** Invite new members. Members only when the owner enabled the permission. */
export function canInviteMembers(
  role: ZoneRole | null | undefined,
  permissions: MemberPermissions = DEFAULT_MEMBER_PERMISSIONS,
): boolean {
  if (role === "owner" || role === "leader" || role === "moderator") return true;
  if (role === "member") return permissions.canInviteMembers === true;
  return false;
}

/** Which roles an actor may hand out through an invite link. */
export function invitableRolesFor(
  role: ZoneRole | null | undefined,
  permissions: MemberPermissions = DEFAULT_MEMBER_PERMISSIONS,
): InvitableZoneRole[] {
  if (role === "owner") return ["member", "moderator", "leader"];
  if (role === "leader") return ["member", "moderator"];
  if (role === "moderator" || role === "member") {
    return canInviteMembers(role, permissions) ? ["member"] : [];
  }
  return [];
}

export function canCreateInviteForRole(
  actorRole: ZoneRole | null | undefined,
  permissions: MemberPermissions,
  targetRole: InvitableZoneRole,
): boolean {
  return invitableRolesFor(actorRole, permissions).includes(targetRole);
}

/** Publish activities inside the Zone: owners/leaders or members with permission. */
export function canCreateActivityInZone(
  role: ZoneRole | null | undefined,
  permissions: MemberPermissions = DEFAULT_MEMBER_PERMISSIONS,
): boolean {
  if (role === "owner" || role === "leader") return true;
  if (role === "member" || role === "moderator") {
    return permissions.canCreateActivities === true;
  }
  return false;
}

/** Organise/cancel any activity in the Zone (used for moderation and attendance). */
export function canOrganizeZoneActivities(role: ZoneRole | null | undefined): boolean {
  return role === "owner" || role === "leader" || role === "moderator";
}

export interface RoleChangeInput {
  actorId: string;
  actorRole: ZoneRole;
  targetUserId: string;
  targetRole: ZoneRole;
  nextRole: AssignableZoneRole;
}

export type PolicyDecision =
  | { allowed: true }
  | { allowed: false; status: 403 | 404 | 409 | 422; code: string; message: string };

/**
 * Role changes are owner-only, scoped to the Zone, cannot touch the owner row and
 * can never be used to self-escalate or grant the owner role.
 */
export function canChangeMemberRole(input: RoleChangeInput): PolicyDecision {
  if (!canAppointRoles(input.actorRole)) {
    return {
      allowed: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Only the Zone owner can change roles.",
    };
  }
  if (input.actorId === input.targetUserId) {
    return {
      allowed: false,
      status: 409,
      code: "CANNOT_CHANGE_OWN_ROLE",
      message: "You cannot change your own role. Transfer ownership instead.",
    };
  }
  if (input.targetRole === "owner") {
    return {
      allowed: false,
      status: 409,
      code: "OWNER_ROLE_PROTECTED",
      message: "The owner role can only change through ownership transfer.",
    };
  }
  if (input.targetRole === input.nextRole) {
    return {
      allowed: false,
      status: 409,
      code: "ROLE_UNCHANGED",
      message: "That member already has this role.",
    };
  }
  return { allowed: true };
}

export interface RemoveMemberInput {
  actorId: string;
  actorRole: ZoneRole | null;
  targetUserId: string;
  targetRole: ZoneRole;
}

/** Removing someone else: owner can remove non-owners; leaders can remove members only. */
export function canRemoveMember(input: RemoveMemberInput): PolicyDecision {
  if (input.actorId === input.targetUserId) {
    return { allowed: false, status: 409, code: "USE_LEAVE", message: "Use leave instead." };
  }
  if (input.targetRole === "owner") {
    return {
      allowed: false,
      status: 409,
      code: "OWNER_PROTECTED",
      message: "The owner cannot be removed. Transfer ownership first.",
    };
  }
  if (input.actorRole === "owner") return { allowed: true };
  if (input.actorRole === "leader" && input.targetRole === "member") return { allowed: true };
  return {
    allowed: false,
    status: 403,
    code: "FORBIDDEN",
    message: "You cannot remove this member.",
  };
}

export interface TransferInput {
  actorId: string;
  actorRole: ZoneRole | null;
  targetUserId: string;
  targetRole: ZoneRole | null;
  confirmText: string;
  zoneName: string;
}

export function canTransferOwnershipTo(input: TransferInput): PolicyDecision {
  if (!canTransferOwnership(input.actorRole)) {
    return {
      allowed: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Only the Zone owner can transfer ownership.",
    };
  }
  if (input.actorId === input.targetUserId) {
    return {
      allowed: false,
      status: 409,
      code: "SAME_OWNER",
      message: "Pick another member to become the owner.",
    };
  }
  if (!input.targetRole) {
    return {
      allowed: false,
      status: 404,
      code: "NOT_FOUND",
      message: "That member is not in this Zone.",
    };
  }
  if (input.confirmText.trim() !== input.zoneName.trim()) {
    return {
      allowed: false,
      status: 422,
      code: "CONFIRMATION_MISMATCH",
      message: "Type the Zone name exactly to confirm the transfer.",
    };
  }
  return { allowed: true };
}

/** Archive, restore and delete all require typing the exact Zone name. */
export function confirmZoneName(confirmText: string, zoneName: string): boolean {
  return confirmText.trim() === zoneName.trim() && confirmText.trim().length > 0;
}

export function normalizeCategory(value: string): string {
  const trimmed = value.trim();
  const match = ZONE_CATEGORIES.find((item) => item.toLowerCase() === trimmed.toLowerCase());
  return match ?? trimmed;
}

// ---------------------------------------------------------------------------
// Slugs and opaque tokens
// ---------------------------------------------------------------------------

export const RESERVED_ZONE_SLUGS = new Set([
  "new",
  "create",
  "invite",
  "invites",
  "manage",
  "join",
  "leave",
  "members",
  "requests",
  "settings",
  "admin",
]);

export function slugifyZoneName(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  if (base.length >= 3 && !RESERVED_ZONE_SLUGS.has(base)) return base;
  const prefixed = `zone-${base || "community"}`.slice(0, 32).replace(/-+$/g, "");
  return prefixed.length >= 3 ? prefixed : "zone-community";
}

/** Returns a slug candidate with a short suffix for uniqueness retries. */
export function slugCandidate(name: string, attempt: number): string {
  const base = slugifyZoneName(name);
  if (attempt === 0) return base;
  const suffix = `-${attempt + 1}`;
  const trimmed = base.slice(0, 60 - suffix.length).replace(/-+$/g, "");
  return `${trimmed}${suffix}`;
}

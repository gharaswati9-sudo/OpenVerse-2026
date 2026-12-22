export const PLATFORM_ROLES = ["member", "moderator", "admin"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const PROFILE_VISIBILITIES = ["public", "zone_members", "private"] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITIES)[number];

export const PROFILE_FIELDS = [
  "bio",
  "city_label",
  "interests",
  "skills",
  "links",
  "avatar",
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

export const DEFAULT_FIELD_VISIBILITY: Record<ProfileField, ProfileVisibility> = {
  bio: "public",
  city_label: "private",
  interests: "public",
  skills: "public",
  links: "public",
  avatar: "public",
};

export const VISIBILITY_LABELS: Record<ProfileVisibility, string> = {
  public: "Public",
  zone_members: "Zone members",
  private: "Only me",
};

export type PlatformAction =
  "view_own_profile" | "moderate_content" | "view_audit_log" | "manage_platform";

const MIN_ROLE_FOR_ACTION: Record<PlatformAction, PlatformRole> = {
  view_own_profile: "member",
  moderate_content: "moderator",
  view_audit_log: "moderator",
  manage_platform: "admin",
};

function roleRank(role: PlatformRole): number {
  return PLATFORM_ROLES.indexOf(role);
}

export function isPlatformRole(value: unknown): value is PlatformRole {
  return typeof value === "string" && (PLATFORM_ROLES as readonly string[]).includes(value);
}

export function hasPlatformRole(role: PlatformRole, required: PlatformRole): boolean {
  return roleRank(role) >= roleRank(required);
}

export function canPlatform(role: PlatformRole, action: PlatformAction): boolean {
  return hasPlatformRole(role, MIN_ROLE_FOR_ACTION[action]);
}

export interface ProfileFieldAccessInput {
  visibility: ProfileVisibility;
  viewerId: string | null;
  ownerId: string;
  sharedZone: boolean;
}

export const PROFILE_VISIBILITY_OPTIONS: readonly ProfileVisibility[] = PROFILE_VISIBILITIES;

export function canViewProfileField({
  visibility,
  viewerId,
  ownerId,
  sharedZone,
}: ProfileFieldAccessInput): boolean {
  if (viewerId && viewerId === ownerId) return true;
  if (visibility === "public") return true;
  if (visibility === "private") return false;
  return sharedZone === true;
}

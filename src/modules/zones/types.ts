// Shared Zone DTO types. Safe to import from client components (type-only, no server code).
import type {
  InvitableZoneRole,
  JoinAction,
  MemberPermissions,
  ZoneJoinPolicy,
  ZoneRole,
  ZoneScope,
  ZoneVisibility,
} from "@/modules/zones/policy";

export interface ZoneSummary {
  id: string;
  name: string;
  slug: string;
  purpose: string;
  category: string;
  visibility: ZoneVisibility;
  joinPolicy: ZoneJoinPolicy;
  scope: ZoneScope;
  coverUrl: string | null;
  ownerUsername: string | null;
  ownerDisplayName: string | null;
  areaLabel: string | null;
  countryCode: string | null;
  isOnline: boolean;
  latCoarse: number | null;
  lngCoarse: number | null;
  memberCount: number;
  upcomingActivityCount: number;
  archived: boolean;
  createdAt: string;
  viewerRole: ZoneRole | null;
  viewerMuted: boolean;
  joinedAt?: string;
}

export interface ZoneRuleView {
  id: string;
  title: string;
  body: string;
  position: number;
}

export interface ZonePersonView {
  userId: string;
  username: string;
  displayName: string;
  image: string | null;
  role: ZoneRole;
  joinedAt: string;
}

export interface ZonePendingRequestView {
  id: string;
  message: string | null;
  createdAt: string;
}

export interface ZoneDetail extends ZoneSummary {
  description: string;
  safetyGuidance: string;
  ownerId: string;
  owner: {
    userId: string;
    username: string | null;
    displayName: string;
    image: string | null;
  };
  rules: ZoneRuleView[];
  roleHolders: ZonePersonView[];
  members: ZonePersonView[] | null;
  memberPermissions: MemberPermissions;
  archivedAt: string | null;
  updatedAt: string;
  viewerPendingRequest: ZonePendingRequestView | null;
  joinRequests: ZoneJoinRequestView[];
  joinAction: JoinAction;
  viewerCanEdit: boolean;
  viewerCanModerate: boolean;
  viewerCanCreateActivity: boolean;
  viewerCanConfigurePermissions: boolean;
  viewerCanManageRoles: boolean;
  viewerCanInvite: boolean;
  viewerCanTransfer: boolean;
  viewerCanArchive: boolean;
  viewerCanLeave: boolean;
}

export interface ZoneInviteView {
  id: string;
  role: InvitableZoneRole;
  createdByDisplayName: string;
  expiresAt: string;
  revokedAt: string | null;
  acceptedAt: string | null;
  declinedAt: string | null;
  createdAt: string;
  status: "active" | "expired" | "revoked" | "accepted" | "declined";
}

export interface CreatedInviteView {
  invite: ZoneInviteView;
  token: string;
  url: string;
}

export interface ZoneJoinRequestView {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  image: string | null;
  message: string | null;
  createdAt: string;
}

export interface ZoneManagementData extends ZoneDetail {
  members: ZonePersonView[];
  invites: ZoneInviteView[];
  joinRequests: ZoneJoinRequestView[];
  assignableRoles: InvitableZoneRole[];
  invitableRoles: InvitableZoneRole[];
}

export interface InvitePreview {
  token: string;
  status: "active" | "expired" | "revoked" | "accepted" | "declined";
  role: InvitableZoneRole;
  expiresAt: string;
  inviterDisplayName: string;
  alreadyMember: boolean;
  zone: {
    name: string;
    purpose: string;
    visibility: ZoneVisibility;
    memberCount: number;
    category: string;
  } | null;
}

export interface ZoneListResult {
  items: ZoneSummary[];
  nextCursor: string | null;
}

import { describe, expect, it } from "vitest";
import {
  canAppointRoles,
  canArchiveZone,
  canChangeMemberRole,
  canConfigureMemberPermissions,
  canCreateActivityInZone,
  canCreateInviteForRole,
  canDeleteZone,
  canDiscoverZone,
  canEditZone,
  canInviteMembers,
  canLeaveZone,
  canManageJoinRequests,
  canModerateZone,
  canRemoveMember,
  canTransferOwnership,
  canTransferOwnershipTo,
  canViewMemberDirectory,
  canViewZone,
  confirmZoneName,
  DEFAULT_MEMBER_PERMISSIONS,
  invitableRolesFor,
  isLinkAccessibleZone,
  normalizeMemberPermissions,
  resolveJoinAction,
  slugCandidate,
  slugifyZoneName,
} from "@/modules/zones/policy";
import { isCategoryHiddenByMute as isCategoryMuted } from "@/modules/safety/policy";

describe("Zone visibility matrix", () => {
  it("allows public and unlisted Zones to be opened by anyone", () => {
    expect(canViewZone({ visibility: "public" })).toBe(true);
    expect(canViewZone({ visibility: "unlisted", viewerRole: null })).toBe(true);
    expect(canViewZone({ visibility: "public", archived: true })).toBe(true);
  });

  it("hides private Zones from non-members and deleted Zones from everyone", () => {
    expect(canViewZone({ visibility: "private", viewerRole: null })).toBe(false);
    expect(canViewZone({ visibility: "private", viewerRole: "member" })).toBe(true);
    expect(canViewZone({ visibility: "private", viewerRole: "moderator" })).toBe(true);
    expect(canViewZone({ visibility: "private", viewerRole: "owner", deleted: true })).toBe(false);
    expect(canViewZone({ visibility: "public", deleted: true })).toBe(false);
  });

  it("only discovers public, active Zones", () => {
    expect(canDiscoverZone({ visibility: "public" })).toBe(true);
    expect(canDiscoverZone({ visibility: "unlisted" })).toBe(false);
    expect(canDiscoverZone({ visibility: "private" })).toBe(false);
    expect(canDiscoverZone({ visibility: "public", archived: true })).toBe(false);
    expect(canDiscoverZone({ visibility: "public", deleted: true })).toBe(false);
  });

  it("only links public and unlisted Zones and limits member directory to members", () => {
    expect(isLinkAccessibleZone("public")).toBe(true);
    expect(isLinkAccessibleZone("unlisted")).toBe(true);
    expect(isLinkAccessibleZone("private")).toBe(false);
    expect(canViewMemberDirectory({ visibility: "public", viewerRole: null })).toBe(false);
    expect(canViewMemberDirectory({ visibility: "public", viewerRole: "member" })).toBe(true);
    expect(canViewMemberDirectory({ visibility: "private", viewerRole: "leader" })).toBe(true);
  });
});

describe("Zone join policy matrix", () => {
  it("resolves open join policy", () => {
    expect(
      resolveJoinAction({ joinPolicy: "open", isMember: false, hasPendingRequest: false }),
    ).toBe("join");
    expect(
      resolveJoinAction({ joinPolicy: "open", isMember: true, hasPendingRequest: false }),
    ).toBe("already_member");
  });

  it("resolves request policy with pending state", () => {
    expect(
      resolveJoinAction({ joinPolicy: "request", isMember: false, hasPendingRequest: false }),
    ).toBe("request");
    expect(
      resolveJoinAction({ joinPolicy: "request", isMember: false, hasPendingRequest: true }),
    ).toBe("pending");
    expect(
      resolveJoinAction({ joinPolicy: "request", isMember: true, hasPendingRequest: false }),
    ).toBe("already_member");
  });

  it("keeps invite-only Zones closed unless invited or a member", () => {
    expect(
      resolveJoinAction({ joinPolicy: "invite_only", isMember: false, hasPendingRequest: false }),
    ).toBe("closed");
    expect(
      resolveJoinAction({ joinPolicy: "invite_only", isMember: false, hasPendingRequest: true }),
    ).toBe("closed");
    expect(
      resolveJoinAction({
        joinPolicy: "invite_only",
        isMember: false,
        hasPendingRequest: false,
        hasValidInvite: true,
      }),
    ).toBe("join");
    expect(
      resolveJoinAction({ joinPolicy: "invite_only", isMember: true, hasPendingRequest: false }),
    ).toBe("already_member");
  });

  it("closes archived or deleted Zones for non-members but keeps membership info", () => {
    for (const joinPolicy of ["open", "request", "invite_only"] as const) {
      expect(
        resolveJoinAction({
          joinPolicy,
          isMember: false,
          hasPendingRequest: false,
          hasValidInvite: true,
          archived: true,
        }),
      ).toBe("closed");
      expect(
        resolveJoinAction({ joinPolicy, isMember: false, hasPendingRequest: false, deleted: true }),
      ).toBe("closed");
      expect(
        resolveJoinAction({ joinPolicy, isMember: true, hasPendingRequest: false, archived: true }),
      ).toBe("already_member");
    }
  });

  it("prevents the last owner from leaving", () => {
    expect(canLeaveZone(null)).toMatchObject({ allowed: false, code: "NOT_A_MEMBER" });
    expect(canLeaveZone("owner", 1)).toMatchObject({ allowed: false, code: "LAST_OWNER" });
    expect(canLeaveZone("owner", 2).allowed).toBe(true);
    expect(canLeaveZone("leader", 1).allowed).toBe(true);
    expect(canLeaveZone("member", 1).allowed).toBe(true);
  });
});

describe("Zone role permissions", () => {
  const permsOff = DEFAULT_MEMBER_PERMISSIONS;
  const permsOn = { canCreateActivities: true, canInviteMembers: true };

  it("restricts editing and role appointment to owner/leader and owner respectively", () => {
    expect(canEditZone("owner")).toBe(true);
    expect(canEditZone("leader")).toBe(true);
    expect(canEditZone("moderator")).toBe(false);
    expect(canEditZone("member")).toBe(false);
    expect(canEditZone(null)).toBe(false);

    expect(canConfigureMemberPermissions("owner")).toBe(true);
    expect(canConfigureMemberPermissions("leader")).toBe(false);

    expect(canAppointRoles("owner")).toBe(true);
    for (const role of ["leader", "moderator", "member", null] as const) {
      expect(canAppointRoles(role)).toBe(false);
      expect(canTransferOwnership(role)).toBe(false);
      expect(canArchiveZone(role)).toBe(false);
      expect(canDeleteZone(role)).toBe(false);
    }
  });

  it("moderates with owner, leader or moderator only", () => {
    expect(canModerateZone("owner")).toBe(true);
    expect(canModerateZone("leader")).toBe(true);
    expect(canModerateZone("moderator")).toBe(true);
    expect(canModerateZone("member")).toBe(false);
    expect(canModerateZone(null)).toBe(false);
    expect(canManageJoinRequests("moderator")).toBe(true);
    expect(canManageJoinRequests("member")).toBe(false);
  });

  it("gates member invites and activity creation on owner-configured permissions", () => {
    expect(canInviteMembers("owner", permsOff)).toBe(true);
    expect(canInviteMembers("leader", permsOff)).toBe(true);
    expect(canInviteMembers("moderator", permsOff)).toBe(true);
    expect(canInviteMembers("member", permsOff)).toBe(false);
    expect(canInviteMembers("member", permsOn)).toBe(true);
    expect(canInviteMembers(null, permsOn)).toBe(false);

    expect(canCreateActivityInZone("owner", permsOff)).toBe(true);
    expect(canCreateActivityInZone("leader", permsOff)).toBe(true);
    expect(canCreateActivityInZone("moderator", permsOff)).toBe(false);
    expect(canCreateActivityInZone("moderator", permsOn)).toBe(true);
    expect(canCreateActivityInZone("member", permsOff)).toBe(false);
    expect(canCreateActivityInZone("member", permsOn)).toBe(true);
    expect(canCreateActivityInZone(null, permsOn)).toBe(false);
  });

  it("limits which roles each role may invite", () => {
    expect(invitableRolesFor("owner")).toEqual(["member", "moderator", "leader"]);
    expect(invitableRolesFor("leader")).toEqual(["member", "moderator"]);
    expect(invitableRolesFor("moderator")).toEqual(["member"]);
    expect(invitableRolesFor("member", permsOff)).toEqual([]);
    expect(invitableRolesFor("member", permsOn)).toEqual(["member"]);
    expect(invitableRolesFor(null, permsOn)).toEqual([]);

    expect(canCreateInviteForRole("leader", permsOff, "leader")).toBe(false);
    expect(canCreateInviteForRole("leader", permsOff, "moderator")).toBe(true);
    expect(canCreateInviteForRole("owner", permsOff, "leader")).toBe(true);
    expect(canCreateInviteForRole("member", permsOff, "member")).toBe(false);
    expect(canCreateInviteForRole("member", permsOn, "member")).toBe(true);
  });

  it("normalizes member permissions defensively", () => {
    expect(normalizeMemberPermissions(null)).toEqual({
      canCreateActivities: false,
      canInviteMembers: false,
    });
    expect(normalizeMemberPermissions({ canCreateActivities: "yes", canInviteMembers: 1 })).toEqual(
      {
        canCreateActivities: false,
        canInviteMembers: false,
      },
    );
    expect(normalizeMemberPermissions({ canCreateActivities: true })).toEqual({
      canCreateActivities: true,
      canInviteMembers: false,
    });
  });
});

describe("Zone member and ownership decisions", () => {
  it("only lets the owner change other non-owner roles", () => {
    expect(
      canChangeMemberRole({
        actorId: "owner-1",
        actorRole: "owner",
        targetUserId: "u2",
        targetRole: "member",
        nextRole: "moderator",
      }),
    ).toEqual({ allowed: true });

    const leaderAttempt = canChangeMemberRole({
      actorId: "leader-1",
      actorRole: "leader",
      targetUserId: "u2",
      targetRole: "member",
      nextRole: "moderator",
    });
    expect(leaderAttempt).toMatchObject({ allowed: false, status: 403, code: "FORBIDDEN" });

    const selfChange = canChangeMemberRole({
      actorId: "owner-1",
      actorRole: "owner",
      targetUserId: "owner-1",
      targetRole: "owner",
      nextRole: "leader",
    });
    expect(selfChange).toMatchObject({
      allowed: false,
      status: 409,
      code: "CANNOT_CHANGE_OWN_ROLE",
    });

    const ownerTarget = canChangeMemberRole({
      actorId: "owner-1",
      actorRole: "owner",
      targetUserId: "owner-2",
      targetRole: "owner",
      nextRole: "member",
    });
    expect(ownerTarget).toMatchObject({
      allowed: false,
      status: 409,
      code: "OWNER_ROLE_PROTECTED",
    });

    const unchanged = canChangeMemberRole({
      actorId: "owner-1",
      actorRole: "owner",
      targetUserId: "u2",
      targetRole: "member",
      nextRole: "member",
    });
    expect(unchanged).toMatchObject({ allowed: false, status: 409, code: "ROLE_UNCHANGED" });
  });

  it("scopes member removal correctly", () => {
    expect(
      canRemoveMember({
        actorId: "u1",
        actorRole: "owner",
        targetUserId: "u1",
        targetRole: "owner",
      }),
    ).toMatchObject({ allowed: false, status: 409, code: "USE_LEAVE" });
    expect(
      canRemoveMember({
        actorId: "u1",
        actorRole: "owner",
        targetUserId: "u2",
        targetRole: "owner",
      }),
    ).toMatchObject({ allowed: false, status: 409, code: "OWNER_PROTECTED" });
    expect(
      canRemoveMember({
        actorId: "u1",
        actorRole: "owner",
        targetUserId: "u2",
        targetRole: "leader",
      }).allowed,
    ).toBe(true);
    expect(
      canRemoveMember({
        actorId: "u1",
        actorRole: "leader",
        targetUserId: "u2",
        targetRole: "member",
      }).allowed,
    ).toBe(true);
    expect(
      canRemoveMember({
        actorId: "u1",
        actorRole: "leader",
        targetUserId: "u2",
        targetRole: "moderator",
      }),
    ).toMatchObject({ allowed: false, status: 403 });
    expect(
      canRemoveMember({
        actorId: "u1",
        actorRole: "moderator",
        targetUserId: "u2",
        targetRole: "member",
      }),
    ).toMatchObject({ allowed: false, status: 403 });
  });

  it("requires exact confirmation and membership for ownership transfer", () => {
    const base = {
      actorId: "owner-1",
      actorRole: "owner" as const,
      targetUserId: "u2",
      targetRole: "leader" as const,
      confirmText: "Clean Air Zone",
      zoneName: "Clean Air Zone",
    };
    expect(canTransferOwnershipTo(base)).toEqual({ allowed: true });
    expect(canTransferOwnershipTo({ ...base, confirmText: "  Clean Air Zone  " })).toEqual({
      allowed: true,
    });
    expect(canTransferOwnershipTo({ ...base, actorRole: "leader" })).toMatchObject({
      allowed: false,
      status: 403,
    });
    expect(canTransferOwnershipTo({ ...base, targetUserId: "owner-1" })).toMatchObject({
      allowed: false,
      status: 409,
      code: "SAME_OWNER",
    });
    expect(canTransferOwnershipTo({ ...base, targetRole: null })).toMatchObject({
      allowed: false,
      status: 404,
      code: "NOT_FOUND",
    });
    expect(canTransferOwnershipTo({ ...base, confirmText: "clean air zone" })).toMatchObject({
      allowed: false,
      status: 422,
      code: "CONFIRMATION_MISMATCH",
    });
  });

  it("confirms Zone names exactly and non-empty", () => {
    expect(confirmZoneName("Clean Air Zone", "Clean Air Zone")).toBe(true);
    expect(confirmZoneName("  Clean Air Zone ", "Clean Air Zone")).toBe(true);
    expect(confirmZoneName("", "")).toBe(false);
    expect(confirmZoneName("   ", "Clean Air Zone")).toBe(false);
    expect(confirmZoneName("Other", "Clean Air Zone")).toBe(false);
  });
});

describe("Zone slugs and category helpers", () => {
  it("slugifies names and avoids reserved slugs", () => {
    expect(slugifyZoneName("Clean Air Zone!")).toBe("clean-air-zone");
    expect(slugifyZoneName("  Jaipur  ")).toBe("jaipur");
    expect(slugifyZoneName("Café & Cycling")).toBe("cafe-cycling");
    expect(slugifyZoneName("AB")).toBe("zone-ab");
    expect(slugifyZoneName("new")).toBe("zone-new");
    expect(slugifyZoneName("invite")).toBe("zone-invite");
    expect(slugifyZoneName("!!!")).toBe("zone-community");
  });

  it("adds unique suffixes after the first attempt", () => {
    expect(slugCandidate("Clean Air Zone", 0)).toBe("clean-air-zone");
    expect(slugCandidate("Clean Air Zone", 1)).toBe("clean-air-zone-2");
    expect(slugCandidate("Clean Air Zone", 2)).toBe("clean-air-zone-3");
    expect(slugCandidate("x".repeat(80), 1).length).toBeLessThanOrEqual(60);
  });

  it("detects muted categories case-insensitively", () => {
    expect(isCategoryMuted("Sports", ["sports", "Music"])).toBe(true);
    expect(isCategoryMuted(" Art ", ["sports"])).toBe(false);
  });
});

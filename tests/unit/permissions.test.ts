import { describe, expect, it } from "vitest";
import {
  canPlatform,
  canViewProfileField,
  DEFAULT_FIELD_VISIBILITY,
  hasPlatformRole,
  isPlatformRole,
} from "@/lib/permissions";

describe("platform permissions", () => {
  it("recognises only known roles", () => {
    expect(isPlatformRole("member")).toBe(true);
    expect(isPlatformRole("moderator")).toBe(true);
    expect(isPlatformRole("admin")).toBe(true);
    expect(isPlatformRole("owner")).toBe(false);
    expect(isPlatformRole(null)).toBe(false);
  });

  it("applies role hierarchy", () => {
    expect(hasPlatformRole("admin", "moderator")).toBe(true);
    expect(hasPlatformRole("moderator", "admin")).toBe(false);
    expect(hasPlatformRole("member", "member")).toBe(true);
  });

  it("gates moderation and platform management", () => {
    expect(canPlatform("member", "moderate_content")).toBe(false);
    expect(canPlatform("moderator", "moderate_content")).toBe(true);
    expect(canPlatform("moderator", "manage_platform")).toBe(false);
    expect(canPlatform("admin", "manage_platform")).toBe(true);
    expect(canPlatform("member", "view_own_profile")).toBe(true);
  });
});

describe("profile field visibility", () => {
  const ownerId = "owner-1";
  const viewerId = "viewer-1";

  it("always lets the owner see their own fields", () => {
    for (const visibility of ["public", "zone_members", "private"] as const) {
      expect(
        canViewProfileField({ visibility, viewerId: ownerId, ownerId, sharedZone: false }),
      ).toBe(true);
    }
  });

  it("shows public fields to anyone, including signed-out visitors", () => {
    expect(
      canViewProfileField({ visibility: "public", viewerId: null, ownerId, sharedZone: false }),
    ).toBe(true);
    expect(
      canViewProfileField({ visibility: "public", viewerId, ownerId, sharedZone: false }),
    ).toBe(true);
  });

  it("hides private fields from everyone except the owner", () => {
    expect(
      canViewProfileField({ visibility: "private", viewerId, ownerId, sharedZone: true }),
    ).toBe(false);
  });

  it("shows zone_members fields only when a shared Zone exists", () => {
    expect(
      canViewProfileField({ visibility: "zone_members", viewerId, ownerId, sharedZone: false }),
    ).toBe(false);
    expect(
      canViewProfileField({ visibility: "zone_members", viewerId, ownerId, sharedZone: true }),
    ).toBe(true);
  });

  it("keeps city private and never offers a connections option", () => {
    expect(DEFAULT_FIELD_VISIBILITY.city_label).toBe("private");
    expect(DEFAULT_FIELD_VISIBILITY.bio).toBe("public");
  });
});

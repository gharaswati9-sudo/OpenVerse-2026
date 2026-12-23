import "server-only";
import { AppError } from "@/lib/errors";
import type { PlatformRole } from "@/lib/permissions";
import { requireApiUser } from "@/lib/api";
import {
  canModeratePlatform,
  isAdminRole,
  type ModerationScopeRequirement,
} from "@/modules/moderation/policy";
import { getPlatformRole } from "@/modules/moderation/repository";

export async function loadPlatformRole(userId: string): Promise<PlatformRole> {
  return (await getPlatformRole(userId)) ?? "member";
}

export async function requireApiModerator(): Promise<{
  userId: string;
  role: PlatformRole;
}> {
  const session = await requireApiUser();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) {
    throw new AppError("FORBIDDEN", "Moderator access required.", 403);
  }
  return { userId: session.userId, role };
}

export async function requireApiAdmin(): Promise<{
  userId: string;
  role: PlatformRole;
}> {
  const session = await requireApiUser();
  const role = await loadPlatformRole(session.userId);
  if (!isAdminRole(role)) {
    throw new AppError("FORBIDDEN", "Admin access required.", 403);
  }
  return { userId: session.userId, role };
}

export async function checkPageAccess(
  userId: string,
  required: ModerationScopeRequirement,
): Promise<{ role: PlatformRole; allowed: boolean }> {
  const role = await loadPlatformRole(userId);
  return {
    role,
    allowed: required === "admin" ? isAdminRole(role) : canModeratePlatform(role),
  };
}

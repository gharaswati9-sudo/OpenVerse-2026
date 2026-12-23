import "server-only";
import { AppError, RateLimitedError } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { cursorIsoDate, cursorUuid, decodeCursor, encodeCursor } from "@/lib/cursor";
import type { PlatformRole } from "@/lib/permissions";
import * as policy from "@/modules/moderation/policy";
import * as repository from "@/modules/moderation/repository";

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function invalidInput(error: {
  flatten: () => { fieldErrors: Record<string, string[]> };
}): AppError {
  return new AppError(
    "INVALID_INPUT",
    "Check the highlighted fields.",
    422,
    error.flatten().fieldErrors,
  );
}

export function fieldError(field: string, message: string): AppError {
  return new AppError("INVALID_INPUT", message, 422, { [field]: [message] });
}

export async function enforceRateLimit(
  key: string,
  limitPolicy: { limit: number; windowSeconds: number },
) {
  const result = await consumeRateLimit(key, limitPolicy.limit, limitPolicy.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

export function parseCursor(cursor: string | undefined): {
  createdAt: string | null;
  id: string | null;
} {
  const decoded = decodeCursor(cursor);
  if (!decoded) return { createdAt: null, id: null };
  const createdAt = cursorIsoDate(decoded.c);
  const id = cursorUuid(decoded.id);
  return createdAt && id ? { createdAt, id } : { createdAt: null, id: null };
}

export function nextCursorFor(
  page: ReadonlyArray<{ createdAt: string; id: string }>,
  hasMore: boolean,
): string | null {
  const last = page[page.length - 1];
  return hasMore && last ? encodeCursor({ c: last.createdAt, id: last.id }) : null;
}

export async function requireModerator(actorId: string): Promise<PlatformRole> {
  const role = (await repository.getPlatformRole(actorId)) ?? "member";
  if (!policy.canModeratePlatform(role)) {
    throw new AppError("FORBIDDEN", "Moderator access required.", 403);
  }
  return role;
}

export async function requireAdmin(actorId: string): Promise<PlatformRole> {
  const role = (await repository.getPlatformRole(actorId)) ?? "member";
  if (!policy.isAdminRole(role)) {
    throw new AppError("FORBIDDEN", "Admin access required.", 403);
  }
  return role;
}

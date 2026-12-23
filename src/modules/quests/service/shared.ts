import "server-only";
import { cursorIsoDate, cursorUuid, decodeCursor } from "@/lib/cursor";
import { AppError, RateLimitedError } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { screenContentFields } from "@/modules/safety/content-policy";
import type { ListCursor } from "@/modules/quests/repository";
import { questListQuerySchema } from "@/modules/quests/schema";

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// Shared helpers and view types
// ---------------------------------------------------------------------------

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

export async function enforceRateLimit(
  key: string,
  policy: { limit: number; windowSeconds: number },
) {
  const result = await consumeRateLimit(key, policy.limit, policy.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

export function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function assertSafeContent(fields: Record<string, string | string[] | null | undefined>) {
  const failure = screenContentFields(fields);
  if (failure) {
    throw new AppError("PROHIBITED_CONTENT", failure.message, 422, {
      [failure.field]: [failure.message],
    });
  }
}

export function parseListQuery(rawQuery?: unknown): { cursor: ListCursor | null; limit: number } {
  const parsed = questListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const decoded = decodeCursor(parsed.data.cursor);
  const createdAt = decoded ? cursorIsoDate(decoded.c) : null;
  const id = decoded ? cursorUuid(decoded.id) : null;
  return {
    cursor: createdAt && id ? { createdAt, id } : null,
    limit: parsed.data.limit,
  };
}

import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { AppError, RateLimitedError } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import * as repository from "@/modules/games/repository";

export const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
export const SESSION_TOKEN_PATTERN = /^[0-9a-f]{64}$/i;

export type PlatformRole = "member" | "moderator" | "admin";

function flattenZod(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const [key, messages] of Object.entries(error.flatten().fieldErrors)) {
    if (messages && messages.length > 0) fieldErrors[key] = messages;
  }
  return fieldErrors;
}

export function invalidInput(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): AppError {
  return new AppError(
    "INVALID_INPUT",
    "Please check the highlighted fields.",
    422,
    flattenZod(error),
  );
}

function mapPlatformRole(role: string | null): PlatformRole {
  if (role === "admin") return "admin";
  if (role === "moderator") return "moderator";
  return "member";
}

export function isPlatformAdmin(role: string | null): boolean {
  return role === "admin";
}

export async function getPlatformRole(userId: string): Promise<PlatformRole> {
  return mapPlatformRole(await repository.getPlatformRole(userId));
}

export async function requirePlatformAdmin(userId: string): Promise<void> {
  if (!isPlatformAdmin(await repository.getPlatformRole(userId))) {
    throw new AppError("FORBIDDEN", "Platform admin access is required.", 403);
  }
}

export async function enforceRateLimit(
  policy: keyof typeof RATE_LIMIT_POLICIES,
  key: string,
): Promise<void> {
  const config = RATE_LIMIT_POLICIES[policy];
  const result = await consumeRateLimit(key, config.limit, config.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenMatches(token: string, storedHash: string): boolean {
  if (!SESSION_TOKEN_PATTERN.test(token)) return false;
  const actual = Buffer.from(hashToken(token.toLowerCase()), "utf8");
  const expected = Buffer.from(storedHash, "utf8");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function toIso(value: Date | string): string {
  return new Date(value).toISOString();
}

export function toNullableIso(value: Date | string | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

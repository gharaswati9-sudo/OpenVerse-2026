export const RATE_LIMIT_POLICIES = {
  usernameCheck: { limit: 30, windowSeconds: 600 },
  usernameChange: { limit: 3, windowSeconds: 86_400 },
} as const;

export type RateLimitPolicyName = keyof typeof RATE_LIMIT_POLICIES;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function evaluateRateLimit(
  count: number,
  limit: number,
  windowStartMs: number,
  windowSeconds: number,
  nowMs: number = Date.now(),
): RateLimitResult {
  const allowed = count <= limit;
  const remaining = Math.max(0, limit - count);
  const resetMs = windowStartMs + windowSeconds * 1000;
  const retryAfterSeconds = allowed ? 0 : Math.max(1, Math.ceil((resetMs - nowMs) / 1000));
  return { allowed, remaining, retryAfterSeconds };
}

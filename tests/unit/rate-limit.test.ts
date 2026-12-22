import { describe, expect, it } from "vitest";
import { evaluateRateLimit, RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";

describe("rate limit policy", () => {
  it("has sane limits for username actions", () => {
    expect(RATE_LIMIT_POLICIES.usernameChange.limit).toBeLessThanOrEqual(5);
    expect(RATE_LIMIT_POLICIES.usernameChange.windowSeconds).toBeGreaterThanOrEqual(3600);
    expect(RATE_LIMIT_POLICIES.usernameCheck.limit).toBeGreaterThan(0);
  });

  it("allows requests up to the limit", () => {
    const windowStart = 1_000_000;
    const now = windowStart + 10_000;
    expect(evaluateRateLimit(1, 3, windowStart, 60, now)).toEqual({
      allowed: true,
      remaining: 2,
      retryAfterSeconds: 0,
    });
    expect(evaluateRateLimit(3, 3, windowStart, 60, now)).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 0,
    });
  });

  it("blocks requests over the limit and reports retry time", () => {
    const windowStart = 1_000_000;
    const now = windowStart + 15_500;
    const result = evaluateRateLimit(4, 3, windowStart, 60, now);
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.retryAfterSeconds).toBe(45);
  });

  it("never returns negative remaining or zero retry when blocked", () => {
    const result = evaluateRateLimit(10, 3, 0, 30, 30_000);
    expect(result.remaining).toBe(0);
    expect(result.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });
});

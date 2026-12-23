import "server-only";
import { createHash } from "node:crypto";
import { query } from "@/lib/db";
import { evaluateRateLimit, type RateLimitResult } from "@/lib/rate-limit/policy";

interface RateLimitRow {
  count: number;
  window_start: Date;
}

export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const result = await query<RateLimitRow>(
    `INSERT INTO rate_limits (key, window_start, count)
     VALUES ($1, to_timestamp(floor(extract(epoch from now()) / $2::double precision) * $2::double precision), 1)
     ON CONFLICT (key, window_start)
     DO UPDATE SET count = rate_limits.count + 1
     RETURNING count, window_start`,
    [key, windowSeconds],
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error("Rate limit query returned no row");
  }
  const evaluation = evaluateRateLimit(
    Number(row.count),
    limit,
    new Date(row.window_start).getTime(),
    windowSeconds,
    Date.now(),
  );
  if (!evaluation.allowed) {
    const policyKey = key.split(":")[0]?.slice(0, 80) || "unknown";
    const subjectHash = createHash("sha256").update(key).digest("hex").slice(0, 32);
    void query("INSERT INTO rate_limit_events (policy_key, subject_hash) VALUES ($1, $2)", [
      policyKey,
      subjectHash,
    ]).catch(() => undefined);
  }
  return evaluation;
}

import "server-only";
import { performance } from "node:perf_hooks";
import { env } from "@/lib/env";
import * as repository from "@/modules/moderation/repository";
import * as schemas from "@/modules/moderation/schema";
import type {
  ModerationActionRecord,
  AdminUserRecord,
  AdminContentItem,
  AuditLogRecord,
  AdminCounts,
  RateLimitSummary,
} from "@/modules/moderation/repository";
import { invalidInput, parseCursor, nextCursorFor, requireModerator } from "./shared";

// ---------------------------------------------------------------------------
// Admin lookups, audit and health
// ---------------------------------------------------------------------------

export interface AdminUserListResult {
  items: AdminUserRecord[];
  nextCursor: string | null;
}

export async function listAdminUsers(
  actorId: string,
  rawQuery: unknown,
): Promise<AdminUserListResult> {
  await requireModerator(actorId);
  const parsed = schemas.adminUserListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const cursor = parseCursor(parsed.data.cursor);
  const rows = await repository.listAdminUsers({
    q: parsed.data.q,
    role: parsed.data.role,
    cursorCreatedAt: cursor.createdAt,
    cursorId: cursor.id,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  return {
    items: page,
    nextCursor: nextCursorFor(
      page.map((item) => ({ createdAt: item.createdAt, id: item.id })),
      hasMore,
    ),
  };
}

export interface AdminContentListResult {
  items: AdminContentItem[];
  type: schemas.AdminContentType;
  nextCursor: string | null;
}

export async function listAdminContent(
  actorId: string,
  rawQuery: unknown,
): Promise<AdminContentListResult> {
  await requireModerator(actorId);
  const parsed = schemas.adminContentQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const type = parsed.data.type ?? "post";
  const cursor = parseCursor(parsed.data.cursor);
  const rows = await repository.listAdminContent({
    type,
    q: parsed.data.q ?? null,
    cursorCreatedAt: cursor.createdAt,
    cursorId: cursor.id,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const items = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  return {
    items,
    type,
    nextCursor: nextCursorFor(
      items.map((item) => ({ createdAt: item.createdAt, id: item.id })),
      hasMore,
    ),
  };
}

export interface AuditListResult {
  items: AuditLogRecord[];
  nextCursor: string | null;
}

export async function listAuditLogs(actorId: string, rawQuery: unknown): Promise<AuditListResult> {
  await requireModerator(actorId);
  const parsed = schemas.adminAuditQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const cursor = parseCursor(parsed.data.cursor);
  const rows = await repository.listAuditLogs({
    entityType: parsed.data.entityType,
    action: parsed.data.action,
    actor: parsed.data.actor,
    cursorCreatedAt: cursor.createdAt,
    cursorId: cursor.id,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  return { items: page, nextCursor: nextCursorFor(page, hasMore) };
}

export interface AdminOverviewResult {
  counts: AdminCounts;
  recentActions: ModerationActionRecord[];
}

export async function getAdminOverview(actorId: string): Promise<AdminOverviewResult> {
  await requireModerator(actorId);
  const [counts, recentActions] = await Promise.all([
    repository.getAdminCounts(),
    repository.listRecentActions(8),
  ]);
  return { counts, recentActions };
}

export interface AdminHealthResult {
  checkedAt: string;
  database: { ok: boolean; latencyMs: number | null };
  outbox: Record<string, number>;
  rateLimits: RateLimitSummary;
  counts: AdminCounts;
  env: Record<string, boolean>;
}

const EMPTY_COUNTS: AdminCounts = {
  openCases: 0,
  urgentCases: 0,
  openAppeals: 0,
  totalUsers: 0,
  totalZones: 0,
  activeSuspensions: 0,
  activeDiscoveryRestrictions: 0,
  reportsLast24h: 0,
  actionsLast24h: 0,
};

export async function getAdminHealth(actorId: string): Promise<AdminHealthResult> {
  await requireModerator(actorId);
  let dbOk = true;
  let latencyMs: number | null = null;
  const started = performance.now();
  try {
    await repository.pingDatabase();
    latencyMs = Math.round((performance.now() - started) * 100) / 100;
  } catch {
    dbOk = false;
  }

  const envSummary: Record<string, boolean> = {
    googleAuth: Boolean(env.AUTH_GOOGLE_CLIENT_ID && env.AUTH_GOOGLE_CLIENT_SECRET),
    cloudinary: Boolean(
      env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
    ),
    resend: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM),
    geocoding: Boolean(env.GEOCODING_API_KEY),
    sentry: Boolean(env.SENTRY_DSN || env.NEXT_PUBLIC_SENTRY_DSN),
    mapTiles: Boolean(env.NEXT_PUBLIC_MAPTILER_KEY),
    cron: Boolean(env.CRON_SECRET),
    peopleRadar: env.FEATURE_PEOPLE_RADAR,
    realtimeChat: env.FEATURE_REALTIME_CHAT,
  };

  if (!dbOk) {
    return {
      checkedAt: new Date().toISOString(),
      database: { ok: false, latencyMs },
      outbox: { pending: 0, processing: 0, done: 0, failed: 0 },
      rateLimits: { total: 0, last24h: 0, byPolicyLast24h: [] },
      counts: EMPTY_COUNTS,
      env: envSummary,
    };
  }

  const [counts, outbox, rateLimits] = await Promise.all([
    repository.getAdminCounts(),
    repository.getOutboxCounts(),
    repository.getRateLimitSummary(),
  ]);

  return {
    checkedAt: new Date().toISOString(),
    database: { ok: true, latencyMs },
    outbox,
    rateLimits,
    counts,
    env: envSummary,
  };
}

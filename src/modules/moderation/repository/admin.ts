import "server-only";
import { query } from "@/lib/db";
import type { PlatformRole } from "@/lib/permissions";
import type { AdminContentType } from "@/modules/moderation/schema";
import { toIso, toRequiredIso, escapeLike, asObject } from "./shared";

// ---------------------------------------------------------------------------
// Admin lookups: users, content, audit, overview, health
// ---------------------------------------------------------------------------

export interface AdminUserRecord {
  id: string;
  username: string | null;
  displayName: string | null;
  email: string | null;
  platformRole: PlatformRole;
  suspendedUntil: string | null;
  discoveryRestrictedUntil: string | null;
  deletedAt: string | null;
  onboardedAt: string | null;
  createdAt: string;
  warningCount: number;
  actionCount: number;
}

interface AdminUserRow {
  id: string;
  username: string | null;
  display_name: string | null;
  email: string | null;
  platform_role: PlatformRole;
  suspended_until: Date | string | null;
  discovery_restricted_until: Date | string | null;
  deleted_at: Date | string | null;
  onboarded_at: Date | string | null;
  created_at: Date | string;
  warning_count: number;
  action_count: number;
}

export interface ListAdminUsersParams {
  q?: string;
  role?: PlatformRole;
  cursorCreatedAt?: string | null;
  cursorId?: string | null;
  limit: number;
}

export async function listAdminUsers(params: ListAdminUsersParams): Promise<AdminUserRecord[]> {
  const clauses: string[] = [];
  const values: unknown[] = [];
  const push = (value: unknown): string => {
    values.push(value);
    return `$${values.length}`;
  };
  if (params.role) clauses.push(`u.platform_role = ${push(params.role)}`);
  if (params.q) {
    const like = `%${escapeLike(params.q)}%`;
    const likeParam = push(like);
    const rawParam = push(params.q);
    clauses.push(`(
      u.username ILIKE ${likeParam} ESCAPE '!'
      OR u.display_name ILIKE ${likeParam} ESCAPE '!'
      OR u.name ILIKE ${likeParam} ESCAPE '!'
      OR u.email ILIKE ${likeParam} ESCAPE '!'
      OR u.id::text = ${rawParam}
    )`);
  }
  if (params.cursorCreatedAt && params.cursorId) {
    const dateParam = push(params.cursorCreatedAt);
    const idParam = push(params.cursorId);
    clauses.push(`(u.created_at, u.id) < (${dateParam}::timestamptz, ${idParam}::uuid)`);
  }
  const limitParam = push(params.limit);
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const result = await query<AdminUserRow>(
    `SELECT u.id, u.username, u.display_name, u.email, u.platform_role, u.suspended_until,
            u.discovery_restricted_until, u.deleted_at, u.onboarded_at, u.created_at,
            (SELECT count(*)::int FROM moderation_actions ma
              WHERE ma.target_user_id = u.id AND ma.action_type = 'warn') AS warning_count,
            (SELECT count(*)::int FROM moderation_actions ma
              WHERE ma.target_user_id = u.id) AS action_count
     FROM users u
     ${where}
     ORDER BY u.created_at DESC, u.id DESC
     LIMIT ${limitParam}`,
    values,
  );
  return result.rows.map((row) => ({
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    platformRole: row.platform_role,
    suspendedUntil: toIso(row.suspended_until),
    discoveryRestrictedUntil: toIso(row.discovery_restricted_until),
    deletedAt: toIso(row.deleted_at),
    onboardedAt: toIso(row.onboarded_at),
    createdAt: toRequiredIso(row.created_at),
    warningCount: Number(row.warning_count ?? 0),
    actionCount: Number(row.action_count ?? 0),
  }));
}

export interface AdminContentItem {
  id: string;
  type: AdminContentType;
  title: string;
  snippet: string | null;
  authorId: string | null;
  authorUsername: string | null;
  authorDisplayName: string | null;
  zoneId: string | null;
  zoneName: string | null;
  zoneSlug: string | null;
  status: string | null;
  createdAt: string;
}

interface AdminContentRow {
  id: string;
  title: string | null;
  snippet: string | null;
  author_id: string | null;
  author_username: string | null;
  author_display_name: string | null;
  zone_id: string | null;
  zone_name: string | null;
  zone_slug: string | null;
  status: string | null;
  created_at: Date | string;
}

export interface ListAdminContentParams {
  type: AdminContentType;
  q: string | null;
  cursorCreatedAt?: string | null;
  cursorId?: string | null;
  limit: number;
}

export async function listAdminContent(
  params: ListAdminContentParams,
): Promise<AdminContentItem[]> {
  const { type, q } = params;
  const clauses: string[] = [];
  const values: unknown[] = [];
  const push = (value: unknown): string => {
    values.push(value);
    return `$${values.length}`;
  };
  let sql: string;
  let createdExpr: string;
  let idExpr: string;
  if (type === "post") {
    createdExpr = "p.created_at";
    idExpr = "p.id";
    if (q) {
      const likeParam = push(`%${escapeLike(q)}%`);
      clauses.push(`(p.title ILIKE ${likeParam} ESCAPE '!' OR p.body ILIKE ${likeParam} ESCAPE '!'
        OR u.username ILIKE ${likeParam} ESCAPE '!' OR z.name ILIKE ${likeParam} ESCAPE '!')`);
    }
    sql = `SELECT p.id, p.title, LEFT(p.body, 200) AS snippet, p.author_id AS author_id,
                  u.username AS author_username, u.display_name AS author_display_name,
                  p.zone_id, z.name AS zone_name, z.slug AS zone_slug, p.status, p.created_at
           FROM zone_posts p
           JOIN users u ON u.id = p.author_id
           JOIN zones z ON z.id = p.zone_id`;
  } else if (type === "comment") {
    createdExpr = "c.created_at";
    idExpr = "c.id";
    if (q) {
      const likeParam = push(`%${escapeLike(q)}%`);
      clauses.push(`(c.body ILIKE ${likeParam} ESCAPE '!' OR p.title ILIKE ${likeParam} ESCAPE '!'
        OR u.username ILIKE ${likeParam} ESCAPE '!')`);
    }
    sql = `SELECT c.id, LEFT(c.body, 120) AS title, p.title AS snippet, c.author_id AS author_id,
                  u.username AS author_username, u.display_name AS author_display_name,
                  p.zone_id, z.name AS zone_name, z.slug AS zone_slug, c.status, c.created_at
           FROM comments c
           JOIN zone_posts p ON p.id = c.post_id
           JOIN zones z ON z.id = p.zone_id
           JOIN users u ON u.id = c.author_id`;
  } else if (type === "quest") {
    createdExpr = "qi.created_at";
    idExpr = "qi.id";
    if (q) {
      const likeParam = push(`%${escapeLike(q)}%`);
      clauses.push(`(qi.title ILIKE ${likeParam} ESCAPE '!' OR qi.goal ILIKE ${likeParam} ESCAPE '!'
        OR u.username ILIKE ${likeParam} ESCAPE '!' OR z.name ILIKE ${likeParam} ESCAPE '!')`);
    }
    sql = `SELECT qi.id, qi.title, LEFT(qi.goal, 200) AS snippet, qi.created_by AS author_id,
                  u.username AS author_username, u.display_name AS author_display_name,
                  qi.zone_id, z.name AS zone_name, z.slug AS zone_slug, qi.status, qi.created_at
           FROM quest_instances qi
           JOIN users u ON u.id = qi.created_by
           JOIN zones z ON z.id = qi.zone_id`;
  } else if (type === "submission") {
    createdExpr = "s.created_at";
    idExpr = "s.id";
    if (q) {
      const likeParam = push(`%${escapeLike(q)}%`);
      clauses.push(`(s.title ILIKE ${likeParam} ESCAPE '!' OR s.text_content ILIKE ${likeParam} ESCAPE '!'
        OR u.username ILIKE ${likeParam} ESCAPE '!')`);
    }
    sql = `SELECT s.id, s.title, LEFT(COALESCE(s.text_content, ''), 200) AS snippet,
                  s.author_id AS author_id, u.username AS author_username,
                  u.display_name AS author_display_name, qi.zone_id, z.name AS zone_name,
                  z.slug AS zone_slug, s.status, s.created_at
           FROM quest_submissions s
           JOIN quest_instances qi ON qi.id = s.quest_instance_id
           JOIN zones z ON z.id = qi.zone_id
           JOIN users u ON u.id = s.author_id`;
  } else if (type === "game_event") {
    createdExpr = "ge.created_at";
    idExpr = "ge.id";
    if (q) {
      const likeParam = push(`%${escapeLike(q)}%`);
      clauses.push(`(ge.title ILIKE ${likeParam} ESCAPE '!' OR ge.description ILIKE ${likeParam} ESCAPE '!'
        OR u.username ILIKE ${likeParam} ESCAPE '!')`);
    }
    sql = `SELECT ge.id, ge.title, LEFT(ge.description, 200) AS snippet,
                  ge.created_by AS author_id, u.username AS author_username,
                  u.display_name AS author_display_name, ge.zone_id, z.name AS zone_name,
                  z.slug AS zone_slug, ge.status, ge.created_at
           FROM game_events ge
           LEFT JOIN zones z ON z.id = ge.zone_id
           LEFT JOIN users u ON u.id = ge.created_by`;
  } else if (type === "activity") {
    createdExpr = "a.created_at";
    idExpr = "a.id";
    if (q) {
      const likeParam = push(`%${escapeLike(q)}%`);
      clauses.push(`(a.title ILIKE ${likeParam} ESCAPE '!' OR a.description ILIKE ${likeParam} ESCAPE '!'
        OR u.username ILIKE ${likeParam} ESCAPE '!')`);
    }
    sql = `SELECT a.id, a.title, LEFT(a.description, 200) AS snippet, a.created_by AS author_id,
                  u.username AS author_username, u.display_name AS author_display_name,
                  a.zone_id, z.name AS zone_name, z.slug AS zone_slug, a.status, a.created_at
           FROM activities a
           JOIN users u ON u.id = a.created_by
           JOIN zones z ON z.id = a.zone_id`;
  } else {
    createdExpr = "pr.created_at";
    idExpr = "pr.id";
    if (q) {
      const likeParam = push(`%${escapeLike(q)}%`);
      clauses.push(`(pr.title ILIKE ${likeParam} ESCAPE '!' OR pr.context ILIKE ${likeParam} ESCAPE '!'
        OR u.username ILIKE ${likeParam} ESCAPE '!')`);
    }
    sql = `SELECT pr.id, pr.title, LEFT(pr.context, 200) AS snippet, pr.created_by AS author_id,
                  u.username AS author_username, u.display_name AS author_display_name,
                  pr.zone_id, z.name AS zone_name, z.slug AS zone_slug, pr.status, pr.created_at
           FROM problems pr
           JOIN users u ON u.id = pr.created_by
           JOIN zones z ON z.id = pr.zone_id`;
  }
  if (params.cursorCreatedAt && params.cursorId) {
    const dateParam = push(params.cursorCreatedAt);
    const idParam = push(params.cursorId);
    clauses.push(`(${createdExpr}, ${idExpr}) < (${dateParam}::timestamptz, ${idParam}::uuid)`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const limitParam = push(params.limit);
  const result = await query<AdminContentRow>(
    `${sql} ${where} ORDER BY ${createdExpr} DESC, ${idExpr} DESC LIMIT ${limitParam}`,
    values,
  );
  return result.rows.map((row) => ({
    id: row.id,
    type,
    title: row.title ?? "(untitled)",
    snippet: row.snippet,
    authorId: row.author_id,
    authorUsername: row.author_username,
    authorDisplayName: row.author_display_name,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneSlug: row.zone_slug,
    status: row.status,
    createdAt: toRequiredIso(row.created_at),
  }));
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  actorUsername: string | null;
  actorDisplayName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ListAuditParams {
  entityType?: string;
  action?: string;
  actor?: string;
  cursorCreatedAt?: string | null;
  cursorId?: string | null;
  limit: number;
}

export async function listAuditLogs(params: ListAuditParams): Promise<AuditLogRecord[]> {
  const clauses: string[] = [];
  const values: unknown[] = [];
  const push = (value: unknown): string => {
    values.push(value);
    return `$${values.length}`;
  };
  if (params.entityType) clauses.push(`al.entity_type = ${push(params.entityType)}`);
  if (params.action) {
    clauses.push(`al.action ILIKE ${push(`%${escapeLike(params.action)}%`)} ESCAPE '!'`);
  }
  if (params.actor) {
    const likeParam = push(`%${escapeLike(params.actor)}%`);
    const rawParam = push(params.actor);
    clauses.push(`(
      al.actor_user_id::text = ${rawParam}
      OR u.username ILIKE ${likeParam} ESCAPE '!'
      OR u.display_name ILIKE ${likeParam} ESCAPE '!'
    )`);
  }
  if (params.cursorCreatedAt && params.cursorId) {
    const dateParam = push(params.cursorCreatedAt);
    const idParam = push(params.cursorId);
    clauses.push(`(al.created_at, al.id) < (${dateParam}::timestamptz, ${idParam}::uuid)`);
  }
  const limitParam = push(params.limit);
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const result = await query<{
    id: string;
    actor_user_id: string | null;
    actor_username: string | null;
    actor_display_name: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    metadata: unknown;
    created_at: Date | string;
  }>(
    `SELECT al.id, al.actor_user_id, u.username AS actor_username,
            u.display_name AS actor_display_name, al.action, al.entity_type,
            al.entity_id, al.metadata, al.created_at
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.actor_user_id
     ${where}
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT ${limitParam}`,
    values,
  );
  return result.rows.map((row) => ({
    id: row.id,
    actorUserId: row.actor_user_id,
    actorUsername: row.actor_username,
    actorDisplayName: row.actor_display_name,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    metadata: asObject(row.metadata),
    createdAt: toRequiredIso(row.created_at),
  }));
}

export interface AdminCounts {
  openCases: number;
  urgentCases: number;
  openAppeals: number;
  totalUsers: number;
  totalZones: number;
  activeSuspensions: number;
  activeDiscoveryRestrictions: number;
  reportsLast24h: number;
  actionsLast24h: number;
}

export async function getAdminCounts(): Promise<AdminCounts> {
  const result = await query<{
    open_cases: number;
    urgent_cases: number;
    open_appeals: number;
    total_users: number;
    total_zones: number;
    active_suspensions: number;
    active_discovery_restrictions: number;
    reports_last_24h: number;
    actions_last_24h: number;
  }>(
    `SELECT
       (SELECT count(*)::int FROM moderation_cases WHERE status IN ('open', 'in_review')) AS open_cases,
       (SELECT count(*)::int FROM moderation_cases
         WHERE status IN ('open', 'in_review') AND priority = 'urgent') AS urgent_cases,
       (SELECT count(*)::int FROM appeals WHERE status IN ('open', 'reviewing')) AS open_appeals,
       (SELECT count(*)::int FROM users WHERE deleted_at IS NULL) AS total_users,
       (SELECT count(*)::int FROM zones WHERE deleted_at IS NULL) AS total_zones,
       (SELECT count(*)::int FROM users
         WHERE suspended_until IS NOT NULL AND suspended_until > now()) AS active_suspensions,
       (SELECT count(*)::int FROM users
         WHERE discovery_restricted_until IS NOT NULL
           AND discovery_restricted_until > now()) AS active_discovery_restrictions,
       (SELECT count(*)::int FROM reports
         WHERE created_at >= now() - interval '24 hours') AS reports_last_24h,
       (SELECT count(*)::int FROM moderation_actions
         WHERE created_at >= now() - interval '24 hours') AS actions_last_24h`,
  );
  const row = result.rows[0];
  return {
    openCases: Number(row?.open_cases ?? 0),
    urgentCases: Number(row?.urgent_cases ?? 0),
    openAppeals: Number(row?.open_appeals ?? 0),
    totalUsers: Number(row?.total_users ?? 0),
    totalZones: Number(row?.total_zones ?? 0),
    activeSuspensions: Number(row?.active_suspensions ?? 0),
    activeDiscoveryRestrictions: Number(row?.active_discovery_restrictions ?? 0),
    reportsLast24h: Number(row?.reports_last_24h ?? 0),
    actionsLast24h: Number(row?.actions_last_24h ?? 0),
  };
}

export async function pingDatabase(): Promise<void> {
  await query("SELECT 1");
}

export async function getOutboxCounts(): Promise<Record<string, number>> {
  const result = await query<{ status: string; count: number }>(
    `SELECT status, count(*)::int AS count FROM job_outbox GROUP BY status`,
  );
  const counts: Record<string, number> = {
    pending: 0,
    processing: 0,
    done: 0,
    failed: 0,
  };
  for (const row of result.rows) counts[row.status] = Number(row.count ?? 0);
  return counts;
}

export interface RateLimitSummary {
  total: number;
  last24h: number;
  byPolicyLast24h: Array<{ policyKey: string; count: number }>;
}

export async function getRateLimitSummary(): Promise<RateLimitSummary> {
  const [totals, byPolicy] = await Promise.all([
    query<{ total: number; last_24h: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE occurred_at >= now() - interval '24 hours')::int AS last_24h
       FROM rate_limit_events`,
    ),
    query<{ policy_key: string; count: number }>(
      `SELECT policy_key, count(*)::int AS count
       FROM rate_limit_events
       WHERE occurred_at >= now() - interval '24 hours'
       GROUP BY policy_key
       ORDER BY count DESC, policy_key ASC
       LIMIT 12`,
    ),
  ]);
  return {
    total: Number(totals.rows[0]?.total ?? 0),
    last24h: Number(totals.rows[0]?.last_24h ?? 0),
    byPolicyLast24h: byPolicy.rows.map((row) => ({
      policyKey: row.policy_key,
      count: Number(row.count ?? 0),
    })),
  };
}

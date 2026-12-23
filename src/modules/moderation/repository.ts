import "server-only";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import { query } from "@/lib/db";
import type { PlatformRole } from "@/lib/permissions";
import type { ReportReason } from "@/modules/safety/policy";
import type {
  AppealStatus,
  ModerationActionType,
  ModerationCaseStatus,
  ModerationPriority,
  ModerationTargetType,
  ZoneRole,
} from "@/modules/moderation/policy";
import type { AdminContentType } from "@/modules/moderation/schema";

type Runner = PoolClient | null | undefined;

async function run<T extends QueryResultRow>(
  client: Runner,
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<T>> {
  if (client) return client.query<T>(text, params);
  return query<T>(text, params);
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toRequiredIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function escapeLike(value: string): string {
  return value.replace(/[!%_]/g, (match) => `!${match}`);
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

// ---------------------------------------------------------------------------
// Roles and moderation scope
// ---------------------------------------------------------------------------

export async function getPlatformRole(
  userId: string,
  client?: Runner,
): Promise<PlatformRole | null> {
  const result = await run<{ platform_role: PlatformRole }>(
    client,
    "SELECT platform_role FROM users WHERE id = $1",
    [userId],
  );
  return result.rows[0]?.platform_role ?? null;
}

export async function getZoneRole(
  userId: string,
  zoneId: string,
  client?: Runner,
): Promise<ZoneRole | null> {
  const result = await run<{ role: ZoneRole }>(
    client,
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return result.rows[0]?.role ?? null;
}

export async function getZoneMembershipForUpdate(
  client: PoolClient,
  zoneId: string,
  userId: string,
): Promise<ZoneRole | null> {
  const result = await client.query<{ role: ZoneRole }>(
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2 FOR UPDATE",
    [zoneId, userId],
  );
  return result.rows[0]?.role ?? null;
}

export async function canModerateAnyZone(userId: string): Promise<boolean> {
  const result = await query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM zone_members
       WHERE user_id = $1 AND role IN ('owner', 'leader', 'moderator')
     ) AS exists`,
    [userId],
  );
  return result.rows[0]?.exists === true;
}

export async function isJoinRequestUserRestricted(
  client: PoolClient,
  requestId: string,
  zoneId: string,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM zone_join_requests jr
       JOIN moderation_actions ma
         ON ma.target_user_id = jr.user_id AND ma.zone_id = jr.zone_id
       WHERE jr.id = $1 AND jr.zone_id = $2
         AND ma.action_type = 'restrict_zone'
         AND ma.expires_at IS NOT NULL
         AND ma.expires_at > now()
         AND NOT EXISTS (
           SELECT 1 FROM appeals a
           WHERE a.action_id = ma.id AND a.status = 'overturned'
         )
     ) AS exists`,
    [requestId, zoneId],
  );
  return result.rows[0]?.exists === true;
}

export async function isUserZoneRestricted(
  userId: string,
  zoneId: string,
  client?: Runner,
): Promise<boolean> {
  const result = await run<{ exists: boolean }>(
    client,
    `SELECT EXISTS (
       SELECT 1 FROM moderation_actions ma
       WHERE ma.action_type = 'restrict_zone'
         AND ma.target_user_id = $1
         AND ma.zone_id = $2
         AND ma.expires_at IS NOT NULL
         AND ma.expires_at > now()
         AND NOT EXISTS (
           SELECT 1 FROM appeals a
           WHERE a.action_id = ma.id AND a.status = 'overturned'
         )
     ) AS exists`,
    [userId, zoneId],
  );
  return result.rows[0]?.exists === true;
}

export async function hasOtherActiveAction(
  client: PoolClient,
  userId: string,
  actionType: "suspend_account" | "restrict_discovery",
  excludeActionId: string,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM moderation_actions ma
       WHERE ma.action_type = $2
         AND ma.target_user_id = $1
         AND ma.id <> $3
         AND (ma.expires_at IS NULL OR ma.expires_at > now())
         AND NOT EXISTS (
           SELECT 1 FROM appeals a
           WHERE a.action_id = ma.id AND a.status = 'overturned'
         )
     ) AS exists`,
    [userId, actionType, excludeActionId],
  );
  return result.rows[0]?.exists === true;
}

// ---------------------------------------------------------------------------
// Cases
// ---------------------------------------------------------------------------

export interface ModerationCaseRecord {
  id: string;
  reportId: string | null;
  targetType: ModerationTargetType;
  targetId: string;
  status: ModerationCaseStatus;
  priority: ModerationPriority;
  assignedTo: string | null;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
}

export interface CaseQueueItem extends ModerationCaseRecord {
  reportReason: ReportReason | null;
  reportDetails: string | null;
  reportTargetLabel: string | null;
  reportStatus: string | null;
  reportCreatedAt: string | null;
  reporterId: string | null;
  reporterUsername: string | null;
  reporterDisplayName: string | null;
  actionCount: number;
}

interface CaseRow {
  id: string;
  report_id: string | null;
  target_type: ModerationTargetType;
  target_id: string;
  status: ModerationCaseStatus;
  priority: ModerationPriority;
  assigned_to: string | null;
  resolution_note: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  closed_at: Date | string | null;
}

interface CaseQueueRow extends CaseRow {
  report_reason: ReportReason | null;
  report_details: string | null;
  report_target_label: string | null;
  report_status: string | null;
  report_created_at: Date | string | null;
  reporter_id: string | null;
  reporter_username: string | null;
  reporter_display_name: string | null;
  action_count: number;
}

function mapCaseRow(row: CaseRow): ModerationCaseRecord {
  return {
    id: row.id,
    reportId: row.report_id,
    targetType: row.target_type,
    targetId: row.target_id,
    status: row.status,
    priority: row.priority,
    assignedTo: row.assigned_to,
    resolutionNote: row.resolution_note,
    createdAt: toRequiredIso(row.created_at),
    updatedAt: toRequiredIso(row.updated_at),
    closedAt: toIso(row.closed_at),
  };
}

function mapCaseQueueRow(row: CaseQueueRow): CaseQueueItem {
  return {
    ...mapCaseRow(row),
    reportReason: row.report_reason,
    reportDetails: row.report_details,
    reportTargetLabel: row.report_target_label,
    reportStatus: row.report_status,
    reportCreatedAt: toIso(row.report_created_at),
    reporterId: row.reporter_id,
    reporterUsername: row.reporter_username,
    reporterDisplayName: row.reporter_display_name,
    actionCount: Number(row.action_count ?? 0),
  };
}

const CASE_COLUMNS = `id, report_id, target_type, target_id, status, priority, assigned_to,
  resolution_note, created_at, updated_at, closed_at`;

export async function findCaseById(
  id: string,
  client?: Runner,
): Promise<ModerationCaseRecord | null> {
  const result = await run<CaseRow>(
    client,
    `SELECT ${CASE_COLUMNS} FROM moderation_cases WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapCaseRow(row) : null;
}

export async function lockCase(
  client: PoolClient,
  id: string,
): Promise<ModerationCaseRecord | null> {
  const result = await client.query<CaseRow>(
    `SELECT ${CASE_COLUMNS} FROM moderation_cases WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapCaseRow(row) : null;
}

export async function getCaseWithReport(
  id: string,
  client?: Runner,
): Promise<CaseQueueItem | null> {
  const result = await run<CaseQueueRow>(
    client,
    `SELECT c.id, c.report_id, c.target_type, c.target_id, c.status, c.priority, c.assigned_to,
            c.resolution_note, c.created_at, c.updated_at, c.closed_at,
            r.reason AS report_reason, r.details AS report_details,
            r.target_label AS report_target_label, r.status AS report_status,
            r.created_at AS report_created_at, r.reporter_id,
            ru.username AS reporter_username, ru.display_name AS reporter_display_name,
            (SELECT count(*)::int FROM moderation_actions ma WHERE ma.case_id = c.id) AS action_count
     FROM moderation_cases c
     LEFT JOIN reports r ON r.id = c.report_id
     LEFT JOIN users ru ON ru.id = r.reporter_id
     WHERE c.id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapCaseQueueRow(row) : null;
}

export interface ListCasesParams {
  status?: ModerationCaseStatus;
  priority?: ModerationPriority;
  targetType?: ModerationTargetType;
  q?: string;
  cursorCreatedAt?: string | null;
  cursorId?: string | null;
  limit: number;
}

export async function listCases(params: ListCasesParams): Promise<CaseQueueItem[]> {
  const clauses: string[] = [];
  const values: unknown[] = [];
  const push = (value: unknown): string => {
    values.push(value);
    return `$${values.length}`;
  };
  if (params.status) clauses.push(`c.status = ${push(params.status)}`);
  if (params.priority) clauses.push(`c.priority = ${push(params.priority)}`);
  if (params.targetType) clauses.push(`c.target_type = ${push(params.targetType)}`);
  if (params.q) {
    const like = `%${escapeLike(params.q)}%`;
    const likeParam = push(like);
    const rawParam = push(params.q);
    clauses.push(`(
      r.target_label ILIKE ${likeParam} ESCAPE '!'
      OR r.details ILIKE ${likeParam} ESCAPE '!'
      OR ru.username ILIKE ${likeParam} ESCAPE '!'
      OR ru.display_name ILIKE ${likeParam} ESCAPE '!'
      OR c.id::text = ${rawParam}
      OR c.target_id::text = ${rawParam}
    )`);
  }
  if (params.cursorCreatedAt && params.cursorId) {
    const dateParam = push(params.cursorCreatedAt);
    const idParam = push(params.cursorId);
    clauses.push(`(c.created_at, c.id) < (${dateParam}::timestamptz, ${idParam}::uuid)`);
  }
  const limitParam = push(params.limit);
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const result = await query<CaseQueueRow>(
    `SELECT c.id, c.report_id, c.target_type, c.target_id, c.status, c.priority, c.assigned_to,
            c.resolution_note, c.created_at, c.updated_at, c.closed_at,
            r.reason AS report_reason, r.details AS report_details,
            r.target_label AS report_target_label, r.status AS report_status,
            r.created_at AS report_created_at, r.reporter_id,
            ru.username AS reporter_username, ru.display_name AS reporter_display_name,
            (SELECT count(*)::int FROM moderation_actions ma WHERE ma.case_id = c.id) AS action_count
     FROM moderation_cases c
     LEFT JOIN reports r ON r.id = c.report_id
     LEFT JOIN users ru ON ru.id = r.reporter_id
     ${where}
     ORDER BY c.created_at DESC, c.id DESC
     LIMIT ${limitParam}`,
    values,
  );
  return result.rows.map(mapCaseQueueRow);
}

export interface UpdateCaseRecordInput {
  status: ModerationCaseStatus;
  priority: ModerationPriority | null;
  resolutionNote: string | null;
}

export async function updateCaseRecord(
  client: PoolClient,
  id: string,
  input: UpdateCaseRecordInput,
): Promise<ModerationCaseRecord | null> {
  const result = await client.query<CaseRow>(
    `UPDATE moderation_cases
     SET status = $2,
         priority = COALESCE($3, priority),
         resolution_note = COALESCE($4, resolution_note),
         closed_at = CASE
           WHEN $2 IN ('resolved', 'dismissed') THEN COALESCE(closed_at, now())
           ELSE NULL
         END
     WHERE id = $1
     RETURNING ${CASE_COLUMNS}`,
    [id, input.status, input.priority, input.resolutionNote],
  );
  const row = result.rows[0];
  return row ? mapCaseRow(row) : null;
}

export async function setCasePriority(
  client: PoolClient,
  id: string,
  priority: ModerationPriority,
): Promise<void> {
  await client.query("UPDATE moderation_cases SET priority = $2 WHERE id = $1", [id, priority]);
}

export async function setReportStatus(
  client: PoolClient,
  reportId: string,
  status: "open" | "reviewed" | "dismissed",
): Promise<void> {
  await client.query(
    `UPDATE reports
     SET status = $2,
         reviewed_at = CASE WHEN $2 = 'open' THEN reviewed_at ELSE now() END
     WHERE id = $1`,
    [reportId, status],
  );
}

// ---------------------------------------------------------------------------
// Moderation actions
// ---------------------------------------------------------------------------

export interface ModerationActionRecord {
  id: string;
  caseId: string | null;
  actorId: string | null;
  actorUsername: string | null;
  actorDisplayName: string | null;
  actionType: ModerationActionType;
  targetUserId: string | null;
  targetType: string | null;
  targetId: string | null;
  zoneId: string | null;
  reason: string;
  expiresAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

interface ActionRow {
  id: string;
  case_id: string | null;
  actor_id: string | null;
  actor_username?: string | null;
  actor_display_name?: string | null;
  action_type: ModerationActionType;
  target_user_id: string | null;
  target_type: string | null;
  target_id: string | null;
  zone_id: string | null;
  reason: string;
  expires_at: Date | string | null;
  metadata: unknown;
  created_at: Date | string;
}

function mapActionRow(row: ActionRow): ModerationActionRecord {
  return {
    id: row.id,
    caseId: row.case_id,
    actorId: row.actor_id,
    actorUsername: row.actor_username ?? null,
    actorDisplayName: row.actor_display_name ?? null,
    actionType: row.action_type,
    targetUserId: row.target_user_id,
    targetType: row.target_type,
    targetId: row.target_id,
    zoneId: row.zone_id,
    reason: row.reason,
    expiresAt: toIso(row.expires_at),
    metadata: asObject(row.metadata),
    createdAt: toRequiredIso(row.created_at),
  };
}

const ACTION_SELECT = `ma.id, ma.case_id, ma.actor_id, au.username AS actor_username,
  au.display_name AS actor_display_name, ma.action_type, ma.target_user_id, ma.target_type,
  ma.target_id, ma.zone_id, ma.reason, ma.expires_at, ma.metadata, ma.created_at
  FROM moderation_actions ma
  LEFT JOIN users au ON au.id = ma.actor_id`;

export async function findActionById(
  id: string,
  client?: Runner,
): Promise<ModerationActionRecord | null> {
  const result = await run<ActionRow>(client, `SELECT ${ACTION_SELECT} WHERE ma.id = $1`, [id]);
  const row = result.rows[0];
  return row ? mapActionRow(row) : null;
}

export async function listCaseActions(caseId: string): Promise<ModerationActionRecord[]> {
  const result = await query<ActionRow>(
    `SELECT ${ACTION_SELECT}
     WHERE ma.case_id = $1
     ORDER BY ma.created_at DESC, ma.id DESC
     LIMIT 200`,
    [caseId],
  );
  return result.rows.map(mapActionRow);
}

export async function listRecentActions(limit = 10): Promise<ModerationActionRecord[]> {
  const result = await query<ActionRow>(
    `SELECT ${ACTION_SELECT}
     ORDER BY ma.created_at DESC, ma.id DESC
     LIMIT $1`,
    [limit],
  );
  return result.rows.map(mapActionRow);
}

export interface InsertActionInput {
  caseId: string | null;
  actorId: string;
  actionType: ModerationActionType;
  targetUserId: string | null;
  targetType: string | null;
  targetId: string | null;
  zoneId: string | null;
  reason: string;
  expiresAt: string | null;
  metadata: Record<string, unknown>;
}

export async function insertModerationAction(
  client: PoolClient,
  input: InsertActionInput,
): Promise<ModerationActionRecord> {
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO moderation_actions
       (case_id, actor_id, action_type, target_user_id, target_type, target_id, zone_id,
        reason, expires_at, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10::jsonb)
     RETURNING id`,
    [
      input.caseId,
      input.actorId,
      input.actionType,
      input.targetUserId,
      input.targetType,
      input.targetId,
      input.zoneId,
      input.reason,
      input.expiresAt,
      JSON.stringify(input.metadata),
    ],
  );
  const id = inserted.rows[0]?.id;
  if (!id) throw new Error("Could not record moderation action.");
  const record = await findActionById(id, client);
  if (!record) throw new Error("Could not load moderation action.");
  return record;
}

// ---------------------------------------------------------------------------
// Moderation target resolution and enforcement helpers
// ---------------------------------------------------------------------------

export interface ModerationTargetInfo {
  exists: boolean;
  ownerId: string | null;
  zoneId: string | null;
  label: string | null;
  status: string | null;
}

interface TargetRow {
  owner_id: string | null;
  zone_id: string | null;
  label: string | null;
  status: string | null;
}

export async function resolveModerationTarget(
  client: Runner,
  targetType: ModerationTargetType,
  targetId: string,
): Promise<ModerationTargetInfo> {
  const empty: ModerationTargetInfo = {
    exists: false,
    ownerId: null,
    zoneId: null,
    label: null,
    status: null,
  };
  let sql: string;
  switch (targetType) {
    case "user":
      sql = `SELECT id AS owner_id, NULL::uuid AS zone_id,
                    COALESCE(NULLIF(display_name, ''), username) AS label, NULL::text AS status
             FROM users WHERE id = $1 AND deleted_at IS NULL`;
      break;
    case "zone":
      sql = `SELECT owner_id, id AS zone_id, name AS label, NULL::text AS status
             FROM zones WHERE id = $1 AND deleted_at IS NULL`;
      break;
    case "activity":
      sql = `SELECT created_by AS owner_id, zone_id, title AS label, status
             FROM activities WHERE id = $1`;
      break;
    case "problem":
      sql = `SELECT created_by AS owner_id, zone_id, title AS label, status
             FROM problems WHERE id = $1`;
      break;
    case "post":
      sql = `SELECT author_id AS owner_id, zone_id, title AS label, status
             FROM zone_posts WHERE id = $1`;
      break;
    case "comment":
      sql = `SELECT c.author_id AS owner_id, p.zone_id, LEFT(c.body, 120) AS label, c.status
             FROM comments c JOIN zone_posts p ON p.id = c.post_id WHERE c.id = $1`;
      break;
    case "quest":
      sql = `SELECT created_by AS owner_id, zone_id, title AS label, status
             FROM quest_instances WHERE id = $1`;
      break;
    case "submission":
      sql = `SELECT s.author_id AS owner_id, q.zone_id, s.title AS label, s.status
             FROM quest_submissions s
             JOIN quest_instances q ON q.id = s.quest_instance_id
             WHERE s.id = $1`;
      break;
    case "game_event":
      sql = `SELECT created_by AS owner_id, zone_id, title AS label, status
             FROM game_events WHERE id = $1`;
      break;
  }
  const result = await run<TargetRow>(client, sql, [targetId]);
  const row = result.rows[0];
  if (!row) return empty;
  return {
    exists: true,
    ownerId: row.owner_id,
    zoneId: row.zone_id,
    label: row.label,
    status: row.status,
  };
}

export interface ModerationUserRecord {
  id: string;
  username: string | null;
  displayName: string | null;
  platformRole: PlatformRole;
  deletedAt: string | null;
  suspendedUntil: string | null;
  discoveryRestrictedUntil: string | null;
  onboardedAt: string | null;
}

interface ModerationUserRow {
  id: string;
  username: string | null;
  display_name: string | null;
  platform_role: PlatformRole;
  deleted_at: Date | string | null;
  suspended_until: Date | string | null;
  discovery_restricted_until: Date | string | null;
  onboarded_at: Date | string | null;
}

function mapModerationUser(row: ModerationUserRow): ModerationUserRecord {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    platformRole: row.platform_role,
    deletedAt: toIso(row.deleted_at),
    suspendedUntil: toIso(row.suspended_until),
    discoveryRestrictedUntil: toIso(row.discovery_restricted_until),
    onboardedAt: toIso(row.onboarded_at),
  };
}

export async function findModerationUser(
  client: Runner,
  userId: string,
): Promise<ModerationUserRecord | null> {
  const result = await run<ModerationUserRow>(
    client,
    `SELECT id, username, display_name, platform_role, deleted_at, suspended_until,
            discovery_restricted_until, onboarded_at
     FROM users WHERE id = $1`,
    [userId],
  );
  const row = result.rows[0];
  return row ? mapModerationUser(row) : null;
}

export async function zoneExists(zoneId: string, client?: Runner): Promise<boolean> {
  const result = await run<{ id: string }>(
    client,
    "SELECT id FROM zones WHERE id = $1 AND deleted_at IS NULL",
    [zoneId],
  );
  return result.rows.length > 0;
}

export async function setPostStatus(
  client: PoolClient,
  postId: string,
  status: "hidden" | "removed",
): Promise<boolean> {
  const result = await client.query(
    "UPDATE zone_posts SET status = $2 WHERE id = $1 AND status <> $2",
    [postId, status],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setCommentStatus(
  client: PoolClient,
  commentId: string,
  status: "hidden" | "removed",
): Promise<boolean> {
  const result = await client.query(
    "UPDATE comments SET status = $2 WHERE id = $1 AND status <> $2",
    [commentId, status],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setSubmissionStatus(
  client: PoolClient,
  submissionId: string,
  status: "hidden",
): Promise<boolean> {
  const result = await client.query(
    "UPDATE quest_submissions SET status = $2 WHERE id = $1 AND status <> $2",
    [submissionId, status],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setProblemStatusForModeration(
  client: PoolClient,
  input: {
    problemId: string;
    actorId: string;
    fromStatus: string | null;
    toStatus: "deferred" | "declined";
    reason: string;
  },
): Promise<boolean> {
  const updated = await client.query(
    "UPDATE problems SET status = $2 WHERE id = $1 AND status <> $2",
    [input.problemId, input.toStatus],
  );
  if ((updated.rowCount ?? 0) === 0) return false;
  await client.query(
    `INSERT INTO problem_status_history (problem_id, actor_id, from_status, to_status, reason)
     VALUES ($1, $2, $3, $4, $5)`,
    [input.problemId, input.actorId, input.fromStatus, input.toStatus, input.reason],
  );
  return true;
}

export async function cancelActivityForModeration(
  client: PoolClient,
  input: { activityId: string; actorId: string; reason: string },
): Promise<boolean> {
  const result = await client.query(
    `UPDATE activities
     SET status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = $3
     WHERE id = $1 AND status = 'published'`,
    [input.activityId, input.actorId, input.reason],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function updateQuestForModeration(
  client: PoolClient,
  input: {
    questId: string;
    nextStatus: "archived" | "cancelled";
    reason: string;
  },
): Promise<boolean> {
  if (input.nextStatus === "cancelled") {
    const result = await client.query(
      `UPDATE quest_instances
       SET status = 'cancelled', cancelled_at = now(), cancelled_reason = $2
       WHERE id = $1 AND status NOT IN ('finalized', 'cancelled')`,
      [input.questId, input.reason],
    );
    return (result.rowCount ?? 0) > 0;
  }
  const result = await client.query(
    `UPDATE quest_instances
     SET status = 'archived'
     WHERE id = $1 AND status NOT IN ('finalized', 'archived')`,
    [input.questId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function cancelGameEventForModeration(
  client: PoolClient,
  input: { eventId: string; reason: string },
): Promise<boolean> {
  const result = await client.query(
    `UPDATE game_events
     SET status = 'cancelled', cancelled_at = now(), cancelled_reason = $2
     WHERE id = $1 AND status <> 'cancelled'`,
    [input.eventId, input.reason],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deleteZoneMembershipForModeration(
  client: PoolClient,
  zoneId: string,
  userId: string,
): Promise<boolean> {
  const result = await client.query(
    "DELETE FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setUserSuspended(
  client: PoolClient,
  userId: string,
  expiresAt: string,
): Promise<boolean> {
  const result = await client.query(
    `UPDATE users
     SET suspended_until = GREATEST(COALESCE(suspended_until, now()), $2::timestamptz)
     WHERE id = $1 AND deleted_at IS NULL`,
    [userId, expiresAt],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setUserDiscoveryRestricted(
  client: PoolClient,
  userId: string,
  expiresAt: string,
): Promise<boolean> {
  const result = await client.query(
    `UPDATE users
     SET discovery_restricted_until =
       GREATEST(COALESCE(discovery_restricted_until, now()), $2::timestamptz)
     WHERE id = $1 AND deleted_at IS NULL`,
    [userId, expiresAt],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function clearUserSuspension(client: PoolClient, userId: string): Promise<void> {
  await client.query("UPDATE users SET suspended_until = NULL WHERE id = $1", [userId]);
}

export async function clearUserDiscoveryRestriction(
  client: PoolClient,
  userId: string,
): Promise<void> {
  await client.query("UPDATE users SET discovery_restricted_until = NULL WHERE id = $1", [userId]);
}

export interface NotificationInput {
  userId: string;
  type: "moderation" | "appeal" | "system";
  title: string;
  body: string;
  linkPath: string | null;
  data?: Record<string, unknown>;
}

export async function insertNotification(
  client: PoolClient,
  input: NotificationInput,
): Promise<void> {
  await client.query(
    `INSERT INTO notifications (user_id, type, title, body, link_path, data)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      input.userId,
      input.type,
      input.title.slice(0, 160),
      input.body.slice(0, 2000),
      input.linkPath,
      JSON.stringify(input.data ?? {}),
    ],
  );
}

// ---------------------------------------------------------------------------
// Appeals
// ---------------------------------------------------------------------------

export interface AppealRecord {
  id: string;
  actionId: string;
  userId: string;
  username: string | null;
  displayName: string | null;
  caseId: string | null;
  reason: string;
  status: AppealStatus;
  reviewerId: string | null;
  reviewerUsername: string | null;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  actionType: ModerationActionType;
  actionReason: string;
  actionTargetType: string | null;
  actionTargetId: string | null;
  actionExpiresAt: string | null;
}

interface AppealRow {
  id: string;
  action_id: string;
  user_id: string;
  username: string | null;
  display_name: string | null;
  case_id: string | null;
  reason: string;
  status: AppealStatus;
  reviewer_id: string | null;
  reviewer_username: string | null;
  resolution_note: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  resolved_at: Date | string | null;
  action_type: ModerationActionType;
  action_reason: string;
  action_target_type: string | null;
  action_target_id: string | null;
  action_expires_at: Date | string | null;
}

const APPEAL_SELECT = `a.id, a.action_id, a.user_id, u.username, u.display_name, a.case_id,
  a.reason, a.status, a.reviewer_id, ru.username AS reviewer_username, a.resolution_note,
  a.created_at, a.updated_at, a.resolved_at,
  ma.action_type, ma.reason AS action_reason, ma.target_type AS action_target_type,
  ma.target_id AS action_target_id, ma.expires_at AS action_expires_at
  FROM appeals a
  JOIN users u ON u.id = a.user_id
  JOIN moderation_actions ma ON ma.id = a.action_id
  LEFT JOIN users ru ON ru.id = a.reviewer_id`;

function mapAppealRow(row: AppealRow): AppealRecord {
  return {
    id: row.id,
    actionId: row.action_id,
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    caseId: row.case_id,
    reason: row.reason,
    status: row.status,
    reviewerId: row.reviewer_id,
    reviewerUsername: row.reviewer_username,
    resolutionNote: row.resolution_note,
    createdAt: toRequiredIso(row.created_at),
    updatedAt: toRequiredIso(row.updated_at),
    resolvedAt: toIso(row.resolved_at),
    actionType: row.action_type,
    actionReason: row.action_reason,
    actionTargetType: row.action_target_type,
    actionTargetId: row.action_target_id,
    actionExpiresAt: toIso(row.action_expires_at),
  };
}

export async function insertAppeal(
  client: PoolClient,
  input: { actionId: string; userId: string; caseId: string | null; reason: string },
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO appeals (action_id, user_id, case_id, reason)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [input.actionId, input.userId, input.caseId, input.reason],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error("Could not record appeal.");
  return id;
}

export async function getAppealDetail(id: string, client?: Runner): Promise<AppealRecord | null> {
  const result = await run<AppealRow>(client, `SELECT ${APPEAL_SELECT} WHERE a.id = $1`, [id]);
  const row = result.rows[0];
  return row ? mapAppealRow(row) : null;
}

export async function listOwnAppeals(userId: string): Promise<AppealRecord[]> {
  const result = await query<AppealRow>(
    `SELECT ${APPEAL_SELECT}
     WHERE a.user_id = $1
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT 50`,
    [userId],
  );
  return result.rows.map(mapAppealRow);
}

export async function listAppealsForCase(caseId: string): Promise<AppealRecord[]> {
  const result = await query<AppealRow>(
    `SELECT ${APPEAL_SELECT}
     WHERE a.case_id = $1 OR ma.case_id = $1
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT 100`,
    [caseId],
  );
  return result.rows.map(mapAppealRow);
}

export interface OwnModerationActionRecord {
  id: string;
  actionType: ModerationActionType;
  reason: string;
  zoneId: string | null;
  zoneName: string | null;
  caseId: string | null;
  expiresAt: string | null;
  createdAt: string;
  hasOpenAppeal: boolean;
}

export async function listOwnModerationActions(
  userId: string,
): Promise<OwnModerationActionRecord[]> {
  const result = await query<{
    id: string;
    action_type: ModerationActionType;
    reason: string;
    zone_id: string | null;
    zone_name: string | null;
    case_id: string | null;
    expires_at: Date | string | null;
    created_at: Date | string;
    has_open_appeal: boolean;
  }>(
    `SELECT ma.id, ma.action_type, ma.reason, ma.zone_id, z.name AS zone_name,
            ma.case_id, ma.expires_at, ma.created_at,
            EXISTS (
              SELECT 1 FROM appeals a
              WHERE a.action_id = ma.id AND a.status IN ('open', 'reviewing')
            ) AS has_open_appeal
     FROM moderation_actions ma
     LEFT JOIN zones z ON z.id = ma.zone_id
     WHERE ma.target_user_id = $1
       AND ma.action_type IN
         ('hide_content', 'remove_content', 'warn', 'remove_member', 'restrict_zone',
          'suspend_account', 'restrict_discovery')
     ORDER BY ma.created_at DESC
     LIMIT 30`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    actionType: row.action_type,
    reason: row.reason,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    caseId: row.case_id,
    expiresAt: toIso(row.expires_at),
    createdAt: toRequiredIso(row.created_at),
    hasOpenAppeal: row.has_open_appeal === true,
  }));
}

export interface ListAppealsParams {
  status?: AppealStatus;
  q?: string;
  cursorCreatedAt?: string | null;
  cursorId?: string | null;
  limit: number;
}

export async function listAppeals(params: ListAppealsParams): Promise<AppealRecord[]> {
  const clauses: string[] = [];
  const values: unknown[] = [];
  const push = (value: unknown): string => {
    values.push(value);
    return `$${values.length}`;
  };
  if (params.status) clauses.push(`a.status = ${push(params.status)}`);
  if (params.q) {
    const like = `%${escapeLike(params.q)}%`;
    const likeParam = push(like);
    const rawParam = push(params.q);
    clauses.push(`(
      u.username ILIKE ${likeParam} ESCAPE '!'
      OR u.display_name ILIKE ${likeParam} ESCAPE '!'
      OR a.reason ILIKE ${likeParam} ESCAPE '!'
      OR a.id::text = ${rawParam}
    )`);
  }
  if (params.cursorCreatedAt && params.cursorId) {
    const dateParam = push(params.cursorCreatedAt);
    const idParam = push(params.cursorId);
    clauses.push(`(a.created_at, a.id) < (${dateParam}::timestamptz, ${idParam}::uuid)`);
  }
  const limitParam = push(params.limit);
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const result = await query<AppealRow>(
    `SELECT ${APPEAL_SELECT}
     ${where}
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT ${limitParam}`,
    values,
  );
  return result.rows.map(mapAppealRow);
}

export interface LockedAppeal {
  id: string;
  actionId: string;
  userId: string;
  caseId: string | null;
  status: AppealStatus;
}

export async function lockAppeal(client: PoolClient, id: string): Promise<LockedAppeal | null> {
  const result = await client.query<{
    id: string;
    action_id: string;
    user_id: string;
    case_id: string | null;
    status: AppealStatus;
  }>(
    `SELECT id, action_id, user_id, case_id, status
     FROM appeals WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    actionId: row.action_id,
    userId: row.user_id,
    caseId: row.case_id,
    status: row.status,
  };
}

export async function updateAppealRecord(
  client: PoolClient,
  input: {
    id: string;
    status: AppealStatus;
    reviewerId: string;
    resolutionNote: string | null;
    resolved: boolean;
  },
): Promise<void> {
  await client.query(
    `UPDATE appeals
     SET status = $2,
         reviewer_id = $3,
         resolution_note = COALESCE($4, resolution_note),
         resolved_at = CASE WHEN $5::boolean THEN COALESCE(resolved_at, now()) ELSE resolved_at END
     WHERE id = $1`,
    [input.id, input.status, input.reviewerId, input.resolutionNote, input.resolved],
  );
}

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

// ---------------------------------------------------------------------------
// Admin configuration
// ---------------------------------------------------------------------------

export interface PlatformCategoryRecord {
  id: string;
  kind: "zone" | "problem" | "quest" | "game";
  value: string;
  label: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface CategoryRow {
  id: string;
  kind: "zone" | "problem" | "quest" | "game";
  value: string;
  label: string;
  active: boolean;
  sort_order: number;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapCategory(row: CategoryRow): PlatformCategoryRecord {
  return {
    id: row.id,
    kind: row.kind,
    value: row.value,
    label: row.label,
    active: row.active,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: toRequiredIso(row.created_at),
    updatedAt: toRequiredIso(row.updated_at),
  };
}

export async function listCategories(): Promise<PlatformCategoryRecord[]> {
  const result = await query<CategoryRow>(
    `SELECT id, kind, value, label, active, sort_order, created_at, updated_at
     FROM platform_categories
     ORDER BY kind ASC, sort_order ASC, label ASC`,
  );
  return result.rows.map(mapCategory);
}

export async function findCategoryById(id: string): Promise<PlatformCategoryRecord | null> {
  const result = await query<CategoryRow>(
    `SELECT id, kind, value, label, active, sort_order, created_at, updated_at
     FROM platform_categories WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapCategory(row) : null;
}

export async function insertCategory(
  client: PoolClient,
  input: {
    kind: "zone" | "problem" | "quest" | "game";
    value: string;
    label: string;
    active: boolean;
    sortOrder: number;
    createdBy: string;
  },
): Promise<PlatformCategoryRecord> {
  const result = await client.query<CategoryRow>(
    `INSERT INTO platform_categories (kind, value, label, active, sort_order, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, kind, value, label, active, sort_order, created_at, updated_at`,
    [input.kind, input.value, input.label, input.active, input.sortOrder, input.createdBy],
  );
  return mapCategory(result.rows[0]);
}

export async function updateCategoryRecord(
  client: PoolClient,
  id: string,
  input: {
    kind: "zone" | "problem" | "quest" | "game";
    value: string;
    label: string;
    active: boolean;
    sortOrder: number;
  },
): Promise<PlatformCategoryRecord | null> {
  const result = await client.query<CategoryRow>(
    `UPDATE platform_categories
     SET kind = $2, value = $3, label = $4, active = $5, sort_order = $6
     WHERE id = $1
     RETURNING id, kind, value, label, active, sort_order, created_at, updated_at`,
    [id, input.kind, input.value, input.label, input.active, input.sortOrder],
  );
  const row = result.rows[0];
  return row ? mapCategory(row) : null;
}

export interface BadgeDefinitionRecord {
  id: string;
  key: string;
  version: number;
  name: string;
  description: string;
  criteria: Record<string, unknown>;
  evidenceRequired: boolean;
  active: boolean;
  createdBy: string | null;
  createdAt: string;
}

interface BadgeRow {
  id: string;
  key: string;
  version: number;
  name: string;
  description: string;
  criteria: unknown;
  evidence_required: boolean;
  active: boolean;
  created_by: string | null;
  created_at: Date | string;
}

function mapBadge(row: BadgeRow): BadgeDefinitionRecord {
  return {
    id: row.id,
    key: row.key,
    version: Number(row.version),
    name: row.name,
    description: row.description,
    criteria: asObject(row.criteria),
    evidenceRequired: row.evidence_required,
    active: row.active,
    createdBy: row.created_by,
    createdAt: toRequiredIso(row.created_at),
  };
}

export async function listBadges(): Promise<BadgeDefinitionRecord[]> {
  const result = await query<BadgeRow>(
    `SELECT id, key, version, name, description, criteria, evidence_required, active,
            created_by, created_at
     FROM badge_definitions
     ORDER BY key ASC, version DESC`,
  );
  return result.rows.map(mapBadge);
}

export async function findBadgeById(id: string): Promise<BadgeDefinitionRecord | null> {
  const result = await query<BadgeRow>(
    `SELECT id, key, version, name, description, criteria, evidence_required, active,
            created_by, created_at
     FROM badge_definitions WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapBadge(row) : null;
}

export async function insertBadgeVersion(
  client: PoolClient,
  input: {
    key: string;
    name: string;
    description: string;
    criteria: Record<string, unknown>;
    evidenceRequired: boolean;
    createdBy: string;
  },
): Promise<BadgeDefinitionRecord> {
  const versionResult = await client.query<{ next_version: number }>(
    `SELECT COALESCE(MAX(version), 0) + 1 AS next_version
     FROM badge_definitions WHERE key = $1`,
    [input.key],
  );
  const version = Number(versionResult.rows[0]?.next_version ?? 1);
  await client.query("UPDATE badge_definitions SET active = false WHERE key = $1", [input.key]);
  const result = await client.query<BadgeRow>(
    `INSERT INTO badge_definitions
       (key, version, name, description, criteria, evidence_required, active, created_by)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, true, $7)
     RETURNING id, key, version, name, description, criteria, evidence_required, active,
               created_by, created_at`,
    [
      input.key,
      version,
      input.name,
      input.description,
      JSON.stringify(input.criteria),
      input.evidenceRequired,
      input.createdBy,
    ],
  );
  return mapBadge(result.rows[0]);
}

export async function setBadgeActive(
  client: PoolClient,
  id: string,
  active: boolean,
): Promise<BadgeDefinitionRecord | null> {
  const result = await client.query<BadgeRow>(
    `UPDATE badge_definitions SET active = $2 WHERE id = $1
     RETURNING id, key, version, name, description, criteria, evidence_required, active,
               created_by, created_at`,
    [id, active],
  );
  const row = result.rows[0];
  return row ? mapBadge(row) : null;
}

export interface QuestTemplateRecord {
  id: string;
  key: string;
  title: string;
  description: string;
  defaults: Record<string, unknown>;
  active: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

interface QuestTemplateRow {
  id: string;
  key: string;
  title: string;
  description: string;
  defaults: unknown;
  active: boolean;
  created_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapTemplate(row: QuestTemplateRow): QuestTemplateRecord {
  return {
    id: row.id,
    key: row.key,
    title: row.title,
    description: row.description,
    defaults: asObject(row.defaults),
    active: row.active,
    createdBy: row.created_by,
    createdAt: toRequiredIso(row.created_at),
    updatedAt: toRequiredIso(row.updated_at),
  };
}

export async function listQuestTemplates(): Promise<QuestTemplateRecord[]> {
  const result = await query<QuestTemplateRow>(
    `SELECT id, key, title, description, defaults, active, created_by, created_at, updated_at
     FROM platform_quest_templates
     ORDER BY active DESC, title ASC`,
  );
  return result.rows.map(mapTemplate);
}

export async function findQuestTemplateById(id: string): Promise<QuestTemplateRecord | null> {
  const result = await query<QuestTemplateRow>(
    `SELECT id, key, title, description, defaults, active, created_by, created_at, updated_at
     FROM platform_quest_templates WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapTemplate(row) : null;
}

export async function insertQuestTemplate(
  client: PoolClient,
  input: {
    key: string;
    title: string;
    description: string;
    defaults: Record<string, unknown>;
    active: boolean;
    createdBy: string;
  },
): Promise<QuestTemplateRecord> {
  const result = await client.query<QuestTemplateRow>(
    `INSERT INTO platform_quest_templates
       (key, title, description, defaults, active, created_by)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6)
     RETURNING id, key, title, description, defaults, active, created_by, created_at, updated_at`,
    [
      input.key,
      input.title,
      input.description,
      JSON.stringify(input.defaults),
      input.active,
      input.createdBy,
    ],
  );
  return mapTemplate(result.rows[0]);
}

export async function updateQuestTemplateRecord(
  client: PoolClient,
  id: string,
  input: {
    title: string;
    description: string;
    defaults: Record<string, unknown>;
    active: boolean;
  },
): Promise<QuestTemplateRecord | null> {
  const result = await client.query<QuestTemplateRow>(
    `UPDATE platform_quest_templates
     SET title = $2, description = $3, defaults = $4::jsonb, active = $5
     WHERE id = $1
     RETURNING id, key, title, description, defaults, active, created_by, created_at, updated_at`,
    [id, input.title, input.description, JSON.stringify(input.defaults), input.active],
  );
  const row = result.rows[0];
  return row ? mapTemplate(row) : null;
}

export interface FeatureFlagRecord {
  key: string;
  enabled: boolean;
  description: string;
  updatedBy: string | null;
  updatedAt: string;
}

export async function listFeatureFlags(): Promise<FeatureFlagRecord[]> {
  const result = await query<{
    key: string;
    enabled: boolean;
    description: string;
    updated_by: string | null;
    updated_at: Date | string;
  }>(
    `SELECT key, enabled, description, updated_by, updated_at
     FROM feature_flags ORDER BY key ASC`,
  );
  return result.rows.map((row) => ({
    key: row.key,
    enabled: row.enabled,
    description: row.description,
    updatedBy: row.updated_by,
    updatedAt: toRequiredIso(row.updated_at),
  }));
}

export async function upsertFeatureFlagRecord(
  client: PoolClient,
  input: { key: string; enabled: boolean; description: string; updatedBy: string },
): Promise<FeatureFlagRecord> {
  const result = await client.query<{
    key: string;
    enabled: boolean;
    description: string;
    updated_by: string | null;
    updated_at: Date | string;
  }>(
    `INSERT INTO feature_flags (key, enabled, description, updated_by)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (key) DO UPDATE
       SET enabled = EXCLUDED.enabled,
           description = EXCLUDED.description,
           updated_by = EXCLUDED.updated_by,
           updated_at = now()
     RETURNING key, enabled, description, updated_by, updated_at`,
    [input.key, input.enabled, input.description, input.updatedBy],
  );
  const row = result.rows[0];
  return {
    key: row.key,
    enabled: row.enabled,
    description: row.description,
    updatedBy: row.updated_by,
    updatedAt: toRequiredIso(row.updated_at),
  };
}

export interface AnnouncementRecord {
  id: string;
  body: string;
  tone: "info" | "warning" | "success";
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AnnouncementRow {
  id: string;
  body: string;
  tone: "info" | "warning" | "success";
  active: boolean;
  starts_at: Date | string | null;
  ends_at: Date | string | null;
  created_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapAnnouncement(row: AnnouncementRow): AnnouncementRecord {
  return {
    id: row.id,
    body: row.body,
    tone: row.tone,
    active: row.active,
    startsAt: toIso(row.starts_at),
    endsAt: toIso(row.ends_at),
    createdBy: row.created_by,
    createdAt: toRequiredIso(row.created_at),
    updatedAt: toRequiredIso(row.updated_at),
  };
}

export async function listAnnouncements(): Promise<AnnouncementRecord[]> {
  const result = await query<AnnouncementRow>(
    `SELECT id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at
     FROM announcements
     ORDER BY created_at DESC`,
  );
  return result.rows.map(mapAnnouncement);
}

export async function listActiveAnnouncements(): Promise<AnnouncementRecord[]> {
  const result = await query<AnnouncementRow>(
    `SELECT id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at
     FROM announcements
     WHERE active = true
       AND (starts_at IS NULL OR starts_at <= now())
       AND (ends_at IS NULL OR ends_at > now())
     ORDER BY created_at DESC
     LIMIT 5`,
  );
  return result.rows.map(mapAnnouncement);
}

export async function findAnnouncementById(id: string): Promise<AnnouncementRecord | null> {
  const result = await query<AnnouncementRow>(
    `SELECT id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at
     FROM announcements WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapAnnouncement(row) : null;
}

export async function insertAnnouncement(
  client: PoolClient,
  input: {
    body: string;
    tone: "info" | "warning" | "success";
    active: boolean;
    startsAt: string | null;
    endsAt: string | null;
    createdBy: string;
  },
): Promise<AnnouncementRecord> {
  const result = await client.query<AnnouncementRow>(
    `INSERT INTO announcements (body, tone, active, starts_at, ends_at, created_by)
     VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz, $6)
     RETURNING id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at`,
    [input.body, input.tone, input.active, input.startsAt, input.endsAt, input.createdBy],
  );
  return mapAnnouncement(result.rows[0]);
}

export async function updateAnnouncementRecord(
  client: PoolClient,
  id: string,
  input: {
    body: string;
    tone: "info" | "warning" | "success";
    active: boolean;
    startsAt: string | null;
    endsAt: string | null;
  },
): Promise<AnnouncementRecord | null> {
  const result = await client.query<AnnouncementRow>(
    `UPDATE announcements
     SET body = $2, tone = $3, active = $4, starts_at = $5::timestamptz, ends_at = $6::timestamptz
     WHERE id = $1
     RETURNING id, body, tone, active, starts_at, ends_at, created_by, created_at, updated_at`,
    [id, input.body, input.tone, input.active, input.startsAt, input.endsAt],
  );
  const row = result.rows[0];
  return row ? mapAnnouncement(row) : null;
}

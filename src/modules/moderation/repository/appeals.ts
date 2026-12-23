import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { AppealStatus, ModerationActionType } from "@/modules/moderation/policy";
import { run, toIso, toRequiredIso, escapeLike } from "./shared";
import type { Runner } from "./shared";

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

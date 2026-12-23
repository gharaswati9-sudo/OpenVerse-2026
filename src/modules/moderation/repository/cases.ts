import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { ReportReason } from "@/modules/safety/policy";
import type {
  ModerationCaseStatus,
  ModerationPriority,
  ModerationTargetType,
} from "@/modules/moderation/policy";
import { run, toIso, toRequiredIso, escapeLike } from "./shared";
import type { Runner } from "./shared";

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

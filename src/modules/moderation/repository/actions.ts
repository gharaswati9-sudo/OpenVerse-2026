import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { ModerationActionType } from "@/modules/moderation/policy";
import { run, toIso, toRequiredIso, asObject } from "./shared";
import type { Runner } from "./shared";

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

import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { CreateMuteInput, CreateReportInput } from "@/modules/safety/schema";
import type { ReportReason, ReportTargetType } from "@/modules/safety/policy";

export interface ReportRecord {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string | null;
  status: "open" | "reviewed" | "dismissed";
  createdAt: string;
}

export interface BlockedUserRecord {
  userId: string;
  username: string;
  displayName: string;
  image: string | null;
  blockedAt: string;
}

export interface MuteRecord {
  id: string;
  targetType: "zone" | "category";
  zoneId: string | null;
  zoneName: string | null;
  zoneSlug: string | null;
  category: string | null;
  createdAt: string;
}

export interface ReportTargetInfo {
  visible: boolean;
  ownerId: string | null;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function hasBlockBetween(a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  const result = await query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM blocks
       WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)
     ) AS exists`,
    [a, b],
  );
  return result.rows[0]?.exists === true;
}

/** Every user id that has a block relationship with userId in either direction. */
export async function listRelatedBlockIds(userId: string): Promise<string[]> {
  const result = await query<{ other_id: string }>(
    `SELECT blocked_id AS other_id FROM blocks WHERE blocker_id = $1
     UNION
     SELECT blocker_id AS other_id FROM blocks WHERE blocked_id = $1`,
    [userId],
  );
  return result.rows.map((row) => row.other_id);
}

export async function isBlockedEitherWay(
  client: PoolClient,
  a: string,
  b: string,
): Promise<boolean> {
  if (a === b) return false;
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM blocks
       WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)
     ) AS exists`,
    [a, b],
  );
  return result.rows[0]?.exists === true;
}

export async function listMutedZoneIds(userId: string): Promise<string[]> {
  const result = await query<{ zone_id: string }>(
    "SELECT zone_id FROM mutes WHERE user_id = $1 AND target_type = 'zone' AND zone_id IS NOT NULL",
    [userId],
  );
  return result.rows.map((row) => row.zone_id);
}

export async function listMutedCategories(userId: string): Promise<string[]> {
  const result = await query<{ category: string }>(
    "SELECT category FROM mutes WHERE user_id = $1 AND target_type = 'category' AND category IS NOT NULL",
    [userId],
  );
  return result.rows.map((row) => row.category);
}

/**
 * Resolves a report target with viewer-aware visibility. Private resources the
 * viewer cannot see report as "not visible" so callers return 404.
 */
export async function resolveReportTarget(
  viewerId: string,
  targetType: ReportTargetType,
  targetId: string,
): Promise<ReportTargetInfo> {
  if (targetType === "user") {
    const result = await query<{ id: string }>(
      "SELECT id FROM users WHERE id = $1 AND onboarded_at IS NOT NULL",
      [targetId],
    );
    const target = result.rows[0];
    if (!target) return { visible: false, ownerId: null };
    const blocked = await hasBlockBetween(viewerId, target.id);
    return { visible: !blocked, ownerId: target.id };
  }
  if (targetType === "zone") {
    const result = await query<{ owner_id: string }>(
      `SELECT z.owner_id
       FROM zones z
       WHERE z.id = $1 AND z.deleted_at IS NULL
         AND (
           z.visibility IN ('public', 'unlisted')
           OR EXISTS (SELECT 1 FROM zone_members zm WHERE zm.zone_id = z.id AND zm.user_id = $2)
         )`,
      [targetId, viewerId],
    );
    const zone = result.rows[0];
    if (!zone) return { visible: false, ownerId: null };
    const blocked = await hasBlockBetween(viewerId, zone.owner_id);
    return { visible: !blocked, ownerId: zone.owner_id };
  }
  if (targetType === "problem") {
    const result = await query<{ created_by: string }>(
      `SELECT p.created_by
       FROM problems p
       JOIN zones z ON z.id = p.zone_id
       WHERE p.id = $1 AND z.deleted_at IS NULL
         AND (
           z.visibility = 'public'
           OR EXISTS (SELECT 1 FROM zone_members zm WHERE zm.zone_id = z.id AND zm.user_id = $2)
         )`,
      [targetId, viewerId],
    );
    const problem = result.rows[0];
    if (!problem) return { visible: false, ownerId: null };
    const blocked = await hasBlockBetween(viewerId, problem.created_by);
    return { visible: !blocked, ownerId: problem.created_by };
  }
  const result = await query<{ created_by: string }>(
    `SELECT a.created_by
     FROM activities a
     JOIN zones z ON z.id = a.zone_id
     WHERE a.id = $1 AND z.deleted_at IS NULL
       AND (
         z.visibility IN ('public', 'unlisted')
         OR EXISTS (SELECT 1 FROM zone_members zm WHERE zm.zone_id = z.id AND zm.user_id = $2)
       )`,
    [targetId, viewerId],
  );
  const activity = result.rows[0];
  if (!activity) return { visible: false, ownerId: null };
  const blocked = await hasBlockBetween(viewerId, activity.created_by);
  return { visible: !blocked, ownerId: activity.created_by };
}

export async function insertReport(
  reporterId: string,
  input: CreateReportInput,
  targetLabel: string | null,
): Promise<ReportRecord | null> {
  const result = await query<{
    id: string;
    target_type: ReportTargetType;
    target_id: string;
    reason: ReportReason;
    details: string | null;
    status: "open" | "reviewed" | "dismissed";
    created_at: Date | string;
  }>(
    `INSERT INTO reports (reporter_id, target_type, target_id, target_label, reason, details)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (reporter_id, target_type, target_id) WHERE status = 'open' DO NOTHING
     RETURNING id, target_type, target_id, reason, details, status, created_at`,
    [
      reporterId,
      input.targetType,
      input.targetId,
      targetLabel,
      input.reason,
      input.details ?? null,
    ],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    reason: row.reason,
    details: row.details,
    status: row.status,
    createdAt: toIso(row.created_at),
  };
}

export async function listOwnReports(userId: string): Promise<ReportRecord[]> {
  const result = await query<{
    id: string;
    target_type: ReportTargetType;
    target_id: string;
    reason: ReportReason;
    details: string | null;
    status: "open" | "reviewed" | "dismissed";
    created_at: Date | string;
  }>(
    `SELECT id, target_type, target_id, reason, details, status, created_at
     FROM reports WHERE reporter_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    reason: row.reason,
    details: row.details,
    status: row.status,
    createdAt: toIso(row.created_at),
  }));
}

export async function insertBlock(blockerId: string, blockedId: string): Promise<void> {
  await query(
    `INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)
     ON CONFLICT (blocker_id, blocked_id) DO NOTHING`,
    [blockerId, blockedId],
  );
}

export async function deleteBlock(blockerId: string, blockedId: string): Promise<boolean> {
  const result = await query("DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2", [
    blockerId,
    blockedId,
  ]);
  return (result.rowCount ?? 0) > 0;
}

export async function listBlockedUsers(userId: string): Promise<BlockedUserRecord[]> {
  const result = await query<{
    id: string;
    username: string | null;
    display_name: string | null;
    image: string | null;
    created_at: Date | string;
  }>(
    `SELECT u.id, u.username, u.display_name, u.image, b.created_at
     FROM blocks b
     JOIN users u ON u.id = b.blocked_id
     WHERE b.blocker_id = $1
     ORDER BY b.created_at DESC
     LIMIT 100`,
    [userId],
  );
  return result.rows.map((row) => ({
    userId: row.id,
    username: row.username ?? "",
    displayName: row.display_name ?? row.username ?? "Zonbify member",
    image: row.image,
    blockedAt: toIso(row.created_at),
  }));
}

export async function isBlockedByViewer(userId: string, targetId: string): Promise<boolean> {
  const result = await query<{ exists: boolean }>(
    "SELECT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = $1 AND blocked_id = $2) AS exists",
    [userId, targetId],
  );
  return result.rows[0]?.exists === true;
}

export async function insertMute(userId: string, input: CreateMuteInput): Promise<void> {
  if (input.targetType === "zone") {
    await query(
      `INSERT INTO mutes (user_id, target_type, zone_id) VALUES ($1, 'zone', $2)
       ON CONFLICT (user_id, zone_id) WHERE target_type = 'zone' DO NOTHING`,
      [userId, input.zoneId],
    );
    return;
  }
  const normalized = input.category.trim().toLowerCase();
  await query(
    `INSERT INTO mutes (user_id, target_type, category) VALUES ($1, 'category', $2)
     ON CONFLICT (user_id, category) WHERE target_type = 'category' DO NOTHING`,
    [userId, normalized],
  );
}

export async function deleteMuteById(userId: string, muteId: string): Promise<boolean> {
  const result = await query("DELETE FROM mutes WHERE id = $1 AND user_id = $2", [muteId, userId]);
  return (result.rowCount ?? 0) > 0;
}

export async function deleteZoneMute(userId: string, zoneId: string): Promise<boolean> {
  const result = await query(
    "DELETE FROM mutes WHERE user_id = $1 AND target_type = 'zone' AND zone_id = $2",
    [userId, zoneId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deleteCategoryMute(userId: string, category: string): Promise<boolean> {
  const result = await query(
    "DELETE FROM mutes WHERE user_id = $1 AND target_type = 'category' AND lower(category) = lower($2)",
    [userId, category],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listMutes(userId: string): Promise<MuteRecord[]> {
  const result = await query<{
    id: string;
    target_type: "zone" | "category";
    zone_id: string | null;
    zone_name: string | null;
    zone_slug: string | null;
    category: string | null;
    created_at: Date | string;
  }>(
    `SELECT m.id, m.target_type, m.zone_id, z.name AS zone_name, z.slug AS zone_slug, m.category, m.created_at
     FROM mutes m
     LEFT JOIN zones z ON z.id = m.zone_id
     WHERE m.user_id = $1
     ORDER BY m.created_at DESC
     LIMIT 100`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    targetType: row.target_type,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneSlug: row.zone_slug,
    category: row.category,
    createdAt: toIso(row.created_at),
  }));
}

export async function userExists(userId: string): Promise<boolean> {
  const result = await query<{ id: string }>(
    "SELECT id FROM users WHERE id = $1 AND onboarded_at IS NOT NULL",
    [userId],
  );
  return result.rows.length > 0;
}

export async function zoneVisibleToViewer(zoneId: string, viewerId: string): Promise<boolean> {
  const result = await query<{ id: string }>(
    `SELECT z.id FROM zones z
     WHERE z.id = $1 AND z.deleted_at IS NULL
       AND (
         z.visibility IN ('public', 'unlisted')
         OR EXISTS (SELECT 1 FROM zone_members zm WHERE zm.zone_id = z.id AND zm.user_id = $2)
       )`,
    [zoneId, viewerId],
  );
  return result.rows.length > 0;
}

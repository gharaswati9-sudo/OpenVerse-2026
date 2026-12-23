import "server-only";
import type { PoolClient } from "pg";
import type { PlatformRole } from "@/lib/permissions";
import type { ModerationTargetType } from "@/modules/moderation/policy";
import { run, toIso } from "./shared";
import type { Runner } from "./shared";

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

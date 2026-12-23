import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import type { PlatformRole } from "@/lib/permissions";
import type { ZoneRole } from "@/modules/moderation/policy";
import { run } from "./shared";
import type { Runner } from "./shared";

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

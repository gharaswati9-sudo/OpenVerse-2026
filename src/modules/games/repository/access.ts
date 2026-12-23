import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import { isUuid } from "./shared";
import type { ZoneForEventRow, UserGameProfileRow } from "./types";

// ---------------------------------------------------------------------------
// Users, Zones and membership helpers
// ---------------------------------------------------------------------------

export async function getPlatformRole(
  userId: string,
): Promise<"member" | "moderator" | "admin" | null> {
  if (!isUuid(userId)) return null;
  const result = await query<{ platform_role: "member" | "moderator" | "admin" }>(
    "SELECT platform_role FROM users WHERE id = $1 AND deleted_at IS NULL",
    [userId],
  );
  return result.rows[0]?.platform_role ?? null;
}

export async function findUserGameProfile(userId: string): Promise<UserGameProfileRow | null> {
  if (!isUuid(userId)) return null;
  const result = await query<UserGameProfileRow>(
    `SELECT id, age_confirmed_at, onboarded_at, deleted_at, platform_role
     FROM users WHERE id = $1`,
    [userId],
  );
  return result.rows[0] ?? null;
}

export async function findZoneForEvent(zoneId: string): Promise<ZoneForEventRow | null> {
  if (!isUuid(zoneId)) return null;
  const result = await query<ZoneForEventRow>(
    `SELECT id, name, slug, visibility, owner_id, archived_at, deleted_at
     FROM zones WHERE id = $1`,
    [zoneId],
  );
  return result.rows[0] ?? null;
}

export async function getZoneMembership(
  zoneId: string,
  userId: string,
): Promise<{ role: "owner" | "leader" | "moderator" | "member" } | null> {
  if (!isUuid(zoneId) || !isUuid(userId)) return null;
  const result = await query<{ role: "owner" | "leader" | "moderator" | "member" }>(
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return result.rows[0] ?? null;
}

export async function getZoneMembershipWithClient(
  client: PoolClient,
  zoneId: string,
  userId: string,
): Promise<{ role: "owner" | "leader" | "moderator" | "member" } | null> {
  if (!isUuid(zoneId) || !isUuid(userId)) return null;
  const result = await client.query<{ role: "owner" | "leader" | "moderator" | "member" }>(
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return result.rows[0] ?? null;
}

export async function listManageableZones(
  userId: string,
  platformAdmin: boolean,
): Promise<Array<{ id: string; name: string; slug: string; role: string }>> {
  if (platformAdmin) {
    const result = await query<{ id: string; name: string; slug: string; role: string }>(
      `SELECT id, name, slug, 'admin'::text AS role
       FROM zones
       WHERE deleted_at IS NULL AND archived_at IS NULL
       ORDER BY name ASC
       LIMIT 200`,
    );
    return result.rows;
  }
  const result = await query<{ id: string; name: string; slug: string; role: string }>(
    `SELECT z.id, z.name, z.slug, zm.role::text AS role
     FROM zones z
     JOIN zone_members zm ON zm.zone_id = z.id
     WHERE zm.user_id = $1
       AND zm.role IN ('owner', 'leader')
       AND z.deleted_at IS NULL
       AND z.archived_at IS NULL
     ORDER BY z.name ASC
     LIMIT 200`,
    [userId],
  );
  return result.rows;
}

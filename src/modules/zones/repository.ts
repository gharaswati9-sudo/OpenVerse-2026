import "server-only";
import type { PoolClient } from "pg";
import { query, withTransaction } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import { encodeGeohash } from "@/lib/maps/geo";
import { enqueueOutbox, isUniqueViolation, writeAudit } from "@/modules/shared/events";
import {
  DEFAULT_MEMBER_PERMISSIONS,
  normalizeMemberPermissions,
  type InvitableZoneRole,
  type MemberPermissions,
  type ZoneJoinPolicy,
  type ZoneRole,
  type ZoneScope,
  type ZoneVisibility,
} from "@/modules/zones/policy";
import type {
  CreateZoneInput,
  UpdateZoneInput,
  ZoneLocationInput,
  ZoneRuleInput,
} from "@/modules/zones/schema";

export interface ZoneRow {
  id: string;
  name: string;
  slug: string;
  purpose: string;
  category: string;
  description: string;
  visibility: ZoneVisibility;
  join_policy: ZoneJoinPolicy;
  scope: ZoneScope;
  owner_id: string;
  member_permissions: unknown;
  safety_guidance: string;
  cover_asset_id: string | null;
  archived_at: Date | string | null;
  archived_by: string | null;
  deleted_at: Date | string | null;
  deleted_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  owner_username: string | null;
  owner_display_name: string | null;
  owner_image: string | null;
  cover_public_id: string | null;
  member_count: number;
  upcoming_activity_count: number;
  area_label: string | null;
  country_code: string | null;
  lat_coarse: string | number | null;
  lng_coarse: string | number | null;
  geohash: string | null;
  is_online: boolean | null;
  viewer_role?: ZoneRole | null;
}

export interface ZoneRuleRecord {
  id: string;
  title: string;
  body: string;
  position: number;
}

export interface ZoneMemberRecord {
  userId: string;
  username: string;
  displayName: string;
  image: string | null;
  role: ZoneRole;
  joinedAt: string;
}

export interface ZoneInviteRecord {
  id: string;
  zoneId: string;
  role: InvitableZoneRole;
  createdBy: string;
  createdByUsername: string | null;
  createdByDisplayName: string | null;
  expiresAt: string;
  revokedAt: string | null;
  acceptedAt: string | null;
  acceptedBy: string | null;
  declinedAt: string | null;
  createdAt: string;
  status: "active" | "expired" | "revoked" | "accepted" | "declined";
}

export interface ZoneInviteWithTokenRecord extends ZoneInviteRecord {
  tokenHash: string;
}

export interface JoinRequestRecord {
  id: string;
  zoneId: string;
  userId: string;
  username: string;
  displayName: string;
  image: string | null;
  message: string | null;
  status: "pending" | "approved" | "declined" | "cancelled";
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface ZoneLocationRecord {
  isOnline: boolean;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number | null;
  lngCoarse: number | null;
  geohash: string | null;
}

interface ZoneCursor {
  createdAt: string;
  id: string;
}

interface MyZoneCursor {
  joinedAt: string;
  zoneId: string;
}

interface MemberCursor {
  joinedAt: string;
  userId: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNumberOrNull(value: string | number | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

const ZONE_SELECT = `
  SELECT z.id, z.name, z.slug, z.purpose, z.category, z.description, z.visibility, z.join_policy,
         z.scope, z.owner_id, z.member_permissions, z.safety_guidance, z.cover_asset_id,
         z.archived_at, z.archived_by, z.deleted_at, z.deleted_by, z.created_at, z.updated_at,
         u.username AS owner_username, u.display_name AS owner_display_name, u.image AS owner_image,
         ua.provider_public_id AS cover_public_id,
         (SELECT COUNT(*)::int FROM zone_members zmc WHERE zmc.zone_id = z.id) AS member_count,
         (SELECT COUNT(*)::int FROM activities ac
           WHERE ac.zone_id = z.id AND ac.status = 'published' AND ac.end_at > now()) AS upcoming_activity_count,
         zl.area_label, zl.country_code, zl.lat_coarse, zl.lng_coarse, zl.geohash, zl.is_online
  FROM zones z
  JOIN users u ON u.id = z.owner_id
  LEFT JOIN uploaded_assets ua ON ua.id = z.cover_asset_id AND ua.status = 'completed'
  LEFT JOIN zone_locations zl ON zl.zone_id = z.id
`;

function mapZone(
  row: ZoneRow & { viewer_role?: ZoneRole | null; viewer_muted?: boolean },
): ZoneRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    purpose: row.purpose,
    category: row.category,
    description: row.description,
    visibility: row.visibility,
    joinPolicy: row.join_policy,
    scope: row.scope,
    ownerId: row.owner_id,
    ownerUsername: row.owner_username,
    ownerDisplayName: row.owner_display_name,
    ownerImage: row.owner_image,
    memberPermissions: normalizeMemberPermissions(row.member_permissions),
    safetyGuidance: row.safety_guidance,
    coverAssetId: row.cover_asset_id,
    coverPublicId: row.cover_public_id,
    archivedAt: toIso(row.archived_at),
    deletedAt: toIso(row.deleted_at),
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date(0).toISOString(),
    memberCount: Number(row.member_count ?? 0),
    upcomingActivityCount: Number(row.upcoming_activity_count ?? 0),
    location:
      row.is_online === null && row.area_label === null && row.lat_coarse === null
        ? null
        : {
            isOnline: row.is_online === true,
            areaLabel: row.area_label,
            countryCode: row.country_code,
            latCoarse: toNumberOrNull(row.lat_coarse),
            lngCoarse: toNumberOrNull(row.lng_coarse),
            geohash: row.geohash,
          },
    viewerRole: row.viewer_role ?? null,
    viewerMuted: row.viewer_muted === true,
  };
}

export interface ZoneRecord {
  id: string;
  name: string;
  slug: string;
  purpose: string;
  category: string;
  description: string;
  visibility: ZoneVisibility;
  joinPolicy: ZoneJoinPolicy;
  scope: ZoneScope;
  ownerId: string;
  ownerUsername: string | null;
  ownerDisplayName: string | null;
  ownerImage: string | null;
  memberPermissions: MemberPermissions;
  safetyGuidance: string;
  coverAssetId: string | null;
  coverPublicId: string | null;
  archivedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
  upcomingActivityCount: number;
  location: ZoneLocationRecord | null;
  viewerRole: ZoneRole | null;
  viewerMuted: boolean;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function listViewerZoneIds(viewerId: string): Promise<Set<string>> {
  const result = await query<{ id: string }>(
    `SELECT zone_id AS id FROM zone_members WHERE user_id = $1`,
    [viewerId],
  );
  return new Set(result.rows.map((row) => row.id));
}

export async function listPublicZones(params: {
  viewerId: string;
  q?: string;
  category?: string;
  cursor: ZoneCursor | null;
  limit: number;
}): Promise<ZoneRecord[]> {
  const values: unknown[] = [params.viewerId];
  const conditions: string[] = [
    "z.visibility = 'public'",
    "z.archived_at IS NULL",
    "z.deleted_at IS NULL",
    `NOT EXISTS (
       SELECT 1 FROM blocks b
       WHERE (b.blocker_id = $1 AND b.blocked_id = z.owner_id)
          OR (b.blocker_id = z.owner_id AND b.blocked_id = $1)
     )`,
    `NOT EXISTS (
       SELECT 1 FROM mutes m
       WHERE m.user_id = $1 AND m.target_type = 'zone' AND m.zone_id = z.id
     )`,
    `NOT EXISTS (
       SELECT 1 FROM mutes m2
       WHERE m2.user_id = $1 AND m2.target_type = 'category' AND lower(m2.category) = lower(z.category)
     )`,
  ];
  if (params.category) {
    values.push(params.category);
    conditions.push(`z.category = $${values.length}`);
  }
  if (params.q) {
    values.push(`%${escapeLike(params.q)}%`);
    conditions.push(
      `(z.name ILIKE $${values.length} ESCAPE '\\' OR z.purpose ILIKE $${values.length} ESCAPE '\\' OR z.category ILIKE $${values.length} ESCAPE '\\')`,
    );
  }
  if (params.cursor) {
    values.push(params.cursor.createdAt, params.cursor.id);
    conditions.push(
      `(z.created_at, z.id) < ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
    );
  }
  values.push(params.limit);
  const result = await query<ZoneRow>(
    `${ZONE_SELECT}
     WHERE ${conditions.join(" AND ")}
     ORDER BY z.created_at DESC, z.id DESC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows.map((row) => mapZone(row));
}

/** Zones the user belongs to (including archived; deleted excluded). */
export async function listMyZones(
  userId: string,
  cursor: MyZoneCursor | null,
  limit: number,
): Promise<Array<ZoneRecord & { joinedAt: string }>> {
  const values: unknown[] = [userId];
  let cursorCondition = "";
  if (cursor) {
    values.push(cursor.joinedAt, cursor.zoneId);
    cursorCondition = `AND (zm.joined_at, zm.zone_id) < ($${values.length - 1}::timestamptz, $${values.length}::uuid)`;
  }
  values.push(limit);
  const result = await query<ZoneRow & { joined_at: Date | string }>(
    `SELECT sub.*, zm.joined_at, zm.role AS viewer_role
     FROM (
       SELECT z.id, z.name, z.slug, z.purpose, z.category, z.description, z.visibility, z.join_policy,
              z.scope, z.owner_id, z.member_permissions, z.safety_guidance, z.cover_asset_id,
              z.archived_at, z.archived_by, z.deleted_at, z.deleted_by, z.created_at, z.updated_at,
              u.username AS owner_username, u.display_name AS owner_display_name, u.image AS owner_image,
              ua.provider_public_id AS cover_public_id,
              (SELECT COUNT(*)::int FROM zone_members zmc WHERE zmc.zone_id = z.id) AS member_count,
              (SELECT COUNT(*)::int FROM activities ac
                WHERE ac.zone_id = z.id AND ac.status = 'published' AND ac.end_at > now()) AS upcoming_activity_count,
              zl.area_label, zl.country_code, zl.lat_coarse, zl.lng_coarse, zl.geohash, zl.is_online
       FROM zones z
       JOIN zone_members zm ON zm.zone_id = z.id AND zm.user_id = $1
       JOIN users u ON u.id = z.owner_id
       LEFT JOIN uploaded_assets ua ON ua.id = z.cover_asset_id AND ua.status = 'completed'
       LEFT JOIN zone_locations zl ON zl.zone_id = z.id
       WHERE z.deleted_at IS NULL
     ) sub
     JOIN zone_members zm ON zm.zone_id = sub.id AND zm.user_id = $1
     WHERE 1 = 1 ${cursorCondition}
     ORDER BY zm.joined_at DESC, zm.zone_id DESC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows.map((row) => ({
    ...mapZone(row),
    joinedAt: toIso(row.joined_at) ?? new Date(0).toISOString(),
  }));
}

export interface ActivityHostZoneRow {
  id: string;
  name: string;
  slug: string;
  role: ZoneRole;
  member_permissions: unknown;
}

export async function listActivityHostZones(userId: string): Promise<ActivityHostZoneRow[]> {
  const result = await query<ActivityHostZoneRow>(
    `SELECT z.id, z.name, z.slug, zm.role, z.member_permissions
     FROM zones z
     JOIN zone_members zm ON zm.zone_id = z.id
     WHERE zm.user_id = $1
       AND z.deleted_at IS NULL
       AND z.archived_at IS NULL
     ORDER BY z.name ASC`,
    [userId],
  );
  return result.rows;
}

export async function findZoneRowBySlug(slug: string): Promise<ZoneRow | null> {
  const result = await query<ZoneRow>(`${ZONE_SELECT} WHERE z.slug = $1`, [slug]);
  return result.rows[0] ?? null;
}

export async function findZoneRowById(zoneId: string): Promise<ZoneRow | null> {
  if (!UUID_PATTERN.test(zoneId)) return null;
  const result = await query<ZoneRow>(`${ZONE_SELECT} WHERE z.id = $1`, [zoneId]);
  return result.rows[0] ?? null;
}

export async function mapZoneRow(
  row: ZoneRow,
  viewer: { role?: ZoneRole | null; muted?: boolean } = {},
): Promise<ZoneRecord> {
  return mapZone({
    ...row,
    viewer_role: viewer.role ?? row.viewer_role ?? null,
    viewer_muted: viewer.muted,
  });
}

export async function getMembership(
  zoneId: string,
  userId: string,
): Promise<{ role: ZoneRole; joinedAt: string } | null> {
  const result = await query<{ role: ZoneRole; joined_at: Date | string }>(
    "SELECT role, joined_at FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  const row = result.rows[0];
  return row
    ? { role: row.role, joinedAt: toIso(row.joined_at) ?? new Date(0).toISOString() }
    : null;
}

export async function getMembershipForUpdate(
  client: PoolClient,
  zoneId: string,
  userId: string,
): Promise<{ role: ZoneRole } | null> {
  const result = await client.query<{ role: ZoneRole }>(
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return result.rows[0] ?? null;
}

export async function listZoneRules(zoneId: string): Promise<ZoneRuleRecord[]> {
  const result = await query<{ id: string; title: string; body: string; position: number }>(
    "SELECT id, title, body, position FROM zone_rules WHERE zone_id = $1 ORDER BY position ASC",
    [zoneId],
  );
  return result.rows;
}

export async function listZoneRoleHolders(zoneId: string): Promise<ZoneMemberRecord[]> {
  const result = await query<{
    user_id: string;
    username: string | null;
    display_name: string | null;
    image: string | null;
    role: ZoneRole;
    joined_at: Date | string;
  }>(
    `SELECT zm.user_id, u.username, u.display_name, u.image, zm.role, zm.joined_at
     FROM zone_members zm
     JOIN users u ON u.id = zm.user_id
     WHERE zm.zone_id = $1 AND zm.role IN ('owner', 'leader', 'moderator')
     ORDER BY CASE zm.role WHEN 'owner' THEN 0 WHEN 'leader' THEN 1 ELSE 2 END, zm.joined_at ASC
     LIMIT 50`,
    [zoneId],
  );
  return result.rows.map((row) => ({
    userId: row.user_id,
    username: row.username ?? "",
    displayName: row.display_name ?? row.username ?? "Zonbify member",
    image: row.image,
    role: row.role,
    joinedAt: toIso(row.joined_at) ?? new Date(0).toISOString(),
  }));
}

export async function listZoneMembers(
  zoneId: string,
  cursor: MemberCursor | null,
  limit: number,
): Promise<ZoneMemberRecord[]> {
  const values: unknown[] = [zoneId];
  let cursorCondition = "";
  if (cursor) {
    values.push(cursor.joinedAt, cursor.userId);
    cursorCondition = `AND (zm.joined_at, zm.user_id) > ($${values.length - 1}::timestamptz, $${values.length}::uuid)`;
  }
  values.push(limit);
  const result = await query<{
    user_id: string;
    username: string | null;
    display_name: string | null;
    image: string | null;
    role: ZoneRole;
    joined_at: Date | string;
  }>(
    `SELECT zm.user_id, u.username, u.display_name, u.image, zm.role, zm.joined_at
     FROM zone_members zm
     JOIN users u ON u.id = zm.user_id
     WHERE zm.zone_id = $1 ${cursorCondition}
     ORDER BY zm.joined_at ASC, zm.user_id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows.map((row) => ({
    userId: row.user_id,
    username: row.username ?? "",
    displayName: row.display_name ?? row.username ?? "Zonbify member",
    image: row.image,
    role: row.role,
    joinedAt: toIso(row.joined_at) ?? new Date(0).toISOString(),
  }));
}

export async function findPendingJoinRequest(
  zoneId: string,
  userId: string,
): Promise<JoinRequestRecord | null> {
  const result = await query<{
    id: string;
    zone_id: string;
    user_id: string;
    username: string | null;
    display_name: string | null;
    image: string | null;
    message: string | null;
    status: "pending";
    decided_by: string | null;
    decided_at: Date | string | null;
    created_at: Date | string;
  }>(
    `SELECT jr.id, jr.zone_id, jr.user_id, u.username, u.display_name, u.image, jr.message, jr.status,
            jr.decided_by, jr.decided_at, jr.created_at
     FROM zone_join_requests jr
     JOIN users u ON u.id = jr.user_id
     WHERE jr.zone_id = $1 AND jr.user_id = $2 AND jr.status = 'pending'`,
    [zoneId, userId],
  );
  const row = result.rows[0];
  return row
    ? {
        id: row.id,
        zoneId: row.zone_id,
        userId: row.user_id,
        username: row.username ?? "",
        displayName: row.display_name ?? row.username ?? "Zonbify member",
        image: row.image,
        message: row.message,
        status: row.status,
        decidedBy: row.decided_by,
        decidedAt: toIso(row.decided_at),
        createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
      }
    : null;
}

export async function listJoinRequests(zoneId: string, limit = 50): Promise<JoinRequestRecord[]> {
  const result = await query<{
    id: string;
    zone_id: string;
    user_id: string;
    username: string | null;
    display_name: string | null;
    image: string | null;
    message: string | null;
    status: "pending" | "approved" | "declined" | "cancelled";
    decided_by: string | null;
    decided_at: Date | string | null;
    created_at: Date | string;
  }>(
    `SELECT jr.id, jr.zone_id, jr.user_id, u.username, u.display_name, u.image, jr.message, jr.status,
            jr.decided_by, jr.decided_at, jr.created_at
     FROM zone_join_requests jr
     JOIN users u ON u.id = jr.user_id
     WHERE jr.zone_id = $1 AND jr.status = 'pending'
     ORDER BY jr.created_at ASC
     LIMIT $2`,
    [zoneId, limit],
  );
  return result.rows.map((row) => ({
    id: row.id,
    zoneId: row.zone_id,
    userId: row.user_id,
    username: row.username ?? "",
    displayName: row.display_name ?? row.username ?? "Zonbify member",
    image: row.image,
    message: row.message,
    status: row.status,
    decidedBy: row.decided_by,
    decidedAt: toIso(row.decided_at),
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
  }));
}

const INVITE_SELECT = `
  SELECT i.id, i.zone_id, i.token_hash, i.role, i.created_by, i.expires_at, i.revoked_at,
         i.declined_by, i.declined_at, i.accepted_by, i.accepted_at, i.created_at,
         u.username AS created_by_username, u.display_name AS created_by_display_name
  FROM zone_invites i
  JOIN users u ON u.id = i.created_by
`;

function inviteStatus(row: {
  revoked_at: Date | string | null;
  accepted_at: Date | string | null;
  declined_at: Date | string | null;
  expires_at: Date | string;
}): ZoneInviteRecord["status"] {
  if (row.accepted_at) return "accepted";
  if (row.declined_at) return "declined";
  if (row.revoked_at) return "revoked";
  if (new Date(row.expires_at).getTime() <= Date.now()) return "expired";
  return "active";
}

function mapInvite(row: {
  id: string;
  zone_id: string;
  token_hash?: string;
  role: InvitableZoneRole;
  created_by: string;
  created_by_username: string | null;
  created_by_display_name: string | null;
  expires_at: Date | string;
  revoked_at: Date | string | null;
  declined_by: string | null;
  declined_at: Date | string | null;
  accepted_by: string | null;
  accepted_at: Date | string | null;
  created_at: Date | string;
}): ZoneInviteRecord {
  return {
    id: row.id,
    zoneId: row.zone_id,
    role: row.role,
    createdBy: row.created_by,
    createdByUsername: row.created_by_username,
    createdByDisplayName: row.created_by_display_name,
    expiresAt: toIso(row.expires_at) ?? new Date(0).toISOString(),
    revokedAt: toIso(row.revoked_at),
    acceptedAt: toIso(row.accepted_at),
    acceptedBy: row.accepted_by,
    declinedAt: toIso(row.declined_at),
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
    status: inviteStatus(row),
  };
}

export async function listZoneInvites(zoneId: string): Promise<ZoneInviteRecord[]> {
  const result = await query<Parameters<typeof mapInvite>[0]>(
    `${INVITE_SELECT} WHERE i.zone_id = $1 ORDER BY i.created_at DESC LIMIT 50`,
    [zoneId],
  );
  return result.rows.map(mapInvite);
}

export async function findInviteByTokenHash(
  tokenHash: string,
): Promise<ZoneInviteWithTokenRecord | null> {
  const result = await query<Parameters<typeof mapInvite>[0]>(
    `${INVITE_SELECT} WHERE i.token_hash = $1`,
    [tokenHash],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { ...mapInvite(row), tokenHash };
}

export async function findInviteForUpdate(
  client: PoolClient,
  tokenHash: string,
): Promise<{
  id: string;
  zoneId: string;
  role: InvitableZoneRole;
  status: ZoneInviteRecord["status"];
  createdBy: string;
} | null> {
  const result = await client.query<{
    id: string;
    zone_id: string;
    role: InvitableZoneRole;
    created_by: string;
    expires_at: Date | string;
    revoked_at: Date | string | null;
    accepted_at: Date | string | null;
    declined_at: Date | string | null;
  }>(
    `SELECT id, zone_id, role, created_by, expires_at, revoked_at, accepted_at, declined_at
     FROM zone_invites WHERE token_hash = $1 FOR UPDATE`,
    [tokenHash],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    zoneId: row.zone_id,
    role: row.role,
    createdBy: row.created_by,
    status: inviteStatus(row),
  };
}

// ---------------------------------------------------------------------------
// Zone creation and updates
// ---------------------------------------------------------------------------

export async function insertZone(
  client: PoolClient,
  input: CreateZoneInput,
  slug: string,
  ownerId: string,
  location: ZoneLocationInput | null,
): Promise<string> {
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO zones (name, slug, purpose, category, description, cover_asset_id, visibility,
                        join_policy, scope, owner_id, member_permissions, safety_guidance)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)
     RETURNING id`,
    [
      input.name,
      slug,
      input.purpose,
      input.category,
      input.description,
      input.coverAssetId ?? null,
      input.visibility,
      input.joinPolicy,
      input.scope,
      ownerId,
      JSON.stringify(DEFAULT_MEMBER_PERMISSIONS),
      input.safetyGuidance,
    ],
  );
  const zoneId = inserted.rows[0]?.id;
  if (!zoneId) throw new Error("Zone insert returned no row");
  await client.query("INSERT INTO zone_members (zone_id, user_id, role) VALUES ($1, $2, 'owner')", [
    zoneId,
    ownerId,
  ]);
  await insertRules(client, zoneId, input.rules, ownerId);
  if (location) {
    await upsertZoneLocationRow(client, zoneId, location);
  }
  if (input.coverAssetId) {
    await client.query(
      `UPDATE uploaded_assets SET parent_type = 'zone', parent_id = $2, completed_at = COALESCE(completed_at, now())
       WHERE id = $1`,
      [input.coverAssetId, zoneId],
    );
  }
  await writeAudit(client, {
    actorUserId: ownerId,
    action: "zone.created",
    entityType: "zone",
    entityId: zoneId,
    metadata: {
      slug,
      visibility: input.visibility,
      joinPolicy: input.joinPolicy,
      scope: input.scope,
    },
  });
  await enqueueOutbox(client, "zone.created", { zoneId, slug, ownerId });
  return zoneId;
}

async function insertRules(
  client: PoolClient,
  zoneId: string,
  rules: ZoneRuleInput[],
  actorId: string,
): Promise<void> {
  for (let index = 0; index < rules.length; index += 1) {
    const rule = rules[index];
    if (!rule) continue;
    await client.query(
      `INSERT INTO zone_rules (zone_id, position, title, body, created_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [zoneId, index, rule.title, rule.body, actorId],
    );
  }
}

async function replaceRules(
  client: PoolClient,
  zoneId: string,
  rules: ZoneRuleInput[],
  actorId: string,
): Promise<void> {
  await client.query("DELETE FROM zone_rules WHERE zone_id = $1", [zoneId]);
  await insertRules(client, zoneId, rules, actorId);
}

export function locationToRow(location: ZoneLocationInput | null): {
  isOnline: boolean;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number | null;
  lngCoarse: number | null;
  geohash: string | null;
} | null {
  if (!location) return null;
  if (location.isOnline) {
    return {
      isOnline: true,
      areaLabel: location.areaLabel ?? "Online",
      countryCode: null,
      latCoarse: null,
      lngCoarse: null,
      geohash: null,
    };
  }
  const lat = location.lat as number;
  const lng = location.lng as number;
  return {
    isOnline: false,
    areaLabel: location.areaLabel ?? null,
    countryCode: location.countryCode ?? null,
    latCoarse: lat,
    lngCoarse: lng,
    geohash: encodeGeohash(lat, lng, 4),
  };
}

async function upsertZoneLocationRow(
  client: PoolClient,
  zoneId: string,
  location: ZoneLocationInput,
): Promise<void> {
  const row = locationToRow(location);
  if (!row) return;
  await client.query(
    `INSERT INTO zone_locations (zone_id, is_online, area_label, country_code, lat_coarse, lng_coarse, geohash)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (zone_id) DO UPDATE
     SET is_online = EXCLUDED.is_online, area_label = EXCLUDED.area_label,
         country_code = EXCLUDED.country_code, lat_coarse = EXCLUDED.lat_coarse,
         lng_coarse = EXCLUDED.lng_coarse, geohash = EXCLUDED.geohash, updated_at = now()`,
    [
      zoneId,
      row.isOnline,
      row.areaLabel,
      row.countryCode,
      row.latCoarse,
      row.lngCoarse,
      row.geohash,
    ],
  );
}

export async function slugExists(slug: string, client?: PoolClient): Promise<boolean> {
  const result = client
    ? await client.query<{ id: string }>("SELECT id FROM zones WHERE slug = $1", [slug])
    : await query<{ id: string }>("SELECT id FROM zones WHERE slug = $1", [slug]);
  return result.rows.length > 0;
}

export async function updateZoneFields(
  client: PoolClient,
  zoneId: string,
  current: ZoneRecord,
  input: UpdateZoneInput,
  nextLocation: ZoneLocationInput | null | undefined,
  actorId: string,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [zoneId];
  const add = (column: string, value: unknown) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  if (input.name !== undefined) add("name", input.name);
  if (input.purpose !== undefined) add("purpose", input.purpose);
  if (input.category !== undefined) add("category", input.category);
  if (input.description !== undefined) add("description", input.description);
  if (input.visibility !== undefined) add("visibility", input.visibility);
  if (input.joinPolicy !== undefined) add("join_policy", input.joinPolicy);
  if (input.scope !== undefined) add("scope", input.scope);
  if (input.safetyGuidance !== undefined) add("safety_guidance", input.safetyGuidance);
  if (input.coverAssetId !== undefined) add("cover_asset_id", input.coverAssetId);

  const effectiveScope = input.scope ?? current.scope;
  if (input.clearLocation || effectiveScope === "global") {
    await client.query("DELETE FROM zone_locations WHERE zone_id = $1", [zoneId]);
    if (input.coverAssetId === null) {
      // already handled by sets below
    }
  } else if (nextLocation !== undefined && nextLocation !== null) {
    await upsertZoneLocationRow(client, zoneId, nextLocation);
  }

  if (sets.length > 0) {
    await client.query(`UPDATE zones SET ${sets.join(", ")} WHERE id = $1`, values);
  }
  if (input.rules !== undefined) {
    await replaceRules(client, zoneId, input.rules, actorId);
  }
  if (input.coverAssetId !== undefined && input.coverAssetId !== current.coverAssetId) {
    if (input.coverAssetId) {
      await client.query(
        `UPDATE uploaded_assets SET parent_type = 'zone', parent_id = $2, completed_at = COALESCE(completed_at, now())
         WHERE id = $1`,
        [input.coverAssetId, zoneId],
      );
    }
    if (current.coverAssetId) {
      await client.query("UPDATE uploaded_assets SET status = 'deleted' WHERE id = $1", [
        current.coverAssetId,
      ]);
    }
  }
  await writeAudit(client, {
    actorUserId: actorId,
    action: "zone.updated",
    entityType: "zone",
    entityId: zoneId,
    metadata: {
      fields: Object.keys(input).filter((key) => key !== "location"),
      locationCleared: input.clearLocation === true,
    },
  });
}

export async function findCoverAssetForZone(
  zoneId: string | null,
  assetId: string,
  ownerId: string,
): Promise<{ id: string; publicId: string; folder: string } | null> {
  const result = await query<{ id: string; provider_public_id: string; folder: string }>(
    `SELECT id, provider_public_id, folder
     FROM uploaded_assets
     WHERE id = $1 AND owner_user_id = $2 AND purpose = 'zone_cover' AND status = 'completed'
       AND (
         parent_type IS NULL
         OR (parent_type = 'zone' AND parent_id = $3::uuid)
       )`,
    [assetId, ownerId, zoneId],
  );
  const row = result.rows[0];
  return row ? { id: row.id, publicId: row.provider_public_id, folder: row.folder } : null;
}

// ---------------------------------------------------------------------------
// Members, invites, join requests
// ---------------------------------------------------------------------------

export async function upsertMembership(
  client: PoolClient,
  zoneId: string,
  userId: string,
  role: ZoneRole,
): Promise<{ created: boolean }> {
  const result = await client.query<{ inserted: boolean }>(
    `INSERT INTO zone_members (zone_id, user_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (zone_id, user_id) DO UPDATE SET role = zone_members.role
     RETURNING (xmax = 0) AS inserted`,
    [zoneId, userId, role],
  );
  return { created: result.rows[0]?.inserted === true };
}

export async function deleteMembership(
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

export async function updateMembershipRole(
  client: PoolClient,
  zoneId: string,
  userId: string,
  role: ZoneRole,
): Promise<void> {
  await client.query("UPDATE zone_members SET role = $3 WHERE zone_id = $1 AND user_id = $2", [
    zoneId,
    userId,
    role,
  ]);
}

export async function insertInvite(
  client: PoolClient,
  input: {
    zoneId: string;
    tokenHash: string;
    role: InvitableZoneRole;
    createdBy: string;
    expiresAt: Date;
  },
): Promise<{ id: string }> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO zone_invites (zone_id, token_hash, role, created_by, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [input.zoneId, input.tokenHash, input.role, input.createdBy, input.expiresAt.toISOString()],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error("Invite insert returned no row");
  return { id };
}

export async function revokeInvite(
  client: PoolClient,
  inviteId: string,
  zoneId: string,
  actorId: string,
): Promise<void> {
  const result = await client.query(
    `UPDATE zone_invites
     SET revoked_at = now()
     WHERE id = $1 AND zone_id = $2 AND revoked_at IS NULL AND accepted_at IS NULL AND declined_at IS NULL`,
    [inviteId, zoneId],
  );
  if ((result.rowCount ?? 0) === 0) {
    throw new AppError("INVITE_NOT_ACTIVE", "That invite is no longer active.", 409);
  }
  await writeAudit(client, {
    actorUserId: actorId,
    action: "zone.invite_revoked",
    entityType: "zone_invite",
    entityId: inviteId,
    metadata: { zoneId },
  });
}

export async function markInviteAccepted(
  client: PoolClient,
  inviteId: string,
  userId: string,
): Promise<void> {
  await client.query(
    `UPDATE zone_invites SET accepted_by = $2, accepted_at = now() WHERE id = $1`,
    [inviteId, userId],
  );
}

export async function markInviteDeclined(
  client: PoolClient,
  inviteId: string,
  userId: string,
): Promise<void> {
  await client.query(
    `UPDATE zone_invites SET declined_by = $2, declined_at = now() WHERE id = $1`,
    [inviteId, userId],
  );
}

export interface JoinableZoneLockRow {
  id: string;
  name: string;
  owner_id: string;
  visibility: ZoneVisibility;
  join_policy: "open" | "request" | "invite_only";
  archived_at: Date | string | null;
  deleted_at: Date | string | null;
}

export async function lockJoinableZone(
  client: PoolClient,
  slug: string,
): Promise<JoinableZoneLockRow | null> {
  const result = await client.query<JoinableZoneLockRow>(
    `SELECT id, name, owner_id, visibility, join_policy, archived_at, deleted_at
     FROM zones WHERE slug = $1 FOR UPDATE`,
    [slug],
  );
  return result.rows[0] ?? null;
}

export async function listZoneManagerIds(client: PoolClient, zoneId: string): Promise<string[]> {
  const result = await client.query<{ user_id: string }>(
    `SELECT user_id FROM zone_members
     WHERE zone_id = $1 AND role IN ('owner', 'leader', 'moderator')
     ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'leader' THEN 1 ELSE 2 END, joined_at ASC
     LIMIT 50`,
    [zoneId],
  );
  return result.rows.map((row) => row.user_id);
}

export async function findUserIdentityWithClient(
  client: PoolClient,
  userId: string,
): Promise<{ username: string | null; displayName: string | null } | null> {
  const result = await client.query<{ username: string | null; display_name: string | null }>(
    "SELECT username, display_name FROM users WHERE id = $1",
    [userId],
  );
  const row = result.rows[0];
  return row ? { username: row.username, displayName: row.display_name } : null;
}

export async function insertJoinRequest(
  client: PoolClient,
  zoneId: string,
  userId: string,
  message: string | null,
): Promise<{ id: string }> {
  try {
    const result = await client.query<{ id: string }>(
      `INSERT INTO zone_join_requests (zone_id, user_id, message)
       VALUES ($1, $2, $3) RETURNING id`,
      [zoneId, userId, message],
    );
    const id = result.rows[0]?.id;
    if (!id) throw new Error("Join request insert returned no row");
    await enqueueOutbox(client, "zone.join_requested", { zoneId, userId, requestId: id });
    return { id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        "REQUEST_PENDING",
        "You already have a pending request for this Zone.",
        409,
      );
    }
    throw error;
  }
}

export async function decideJoinRequest(
  client: PoolClient,
  requestId: string,
  zoneId: string,
  actorId: string,
  decision: "approve" | "decline",
): Promise<{ requestId: string; userId: string; status: "approved" | "declined" }> {
  const locked = await client.query<{ id: string; user_id: string; status: string }>(
    "SELECT id, user_id, status FROM zone_join_requests WHERE id = $1 AND zone_id = $2 FOR UPDATE",
    [requestId, zoneId],
  );
  const row = locked.rows[0];
  if (!row) throw new NotFoundError("Join request not found.");
  if (row.status !== "pending") {
    throw new AppError("REQUEST_CLOSED", "That join request has already been decided.", 409);
  }
  const nextStatus = decision === "approve" ? "approved" : "declined";
  await client.query(
    `UPDATE zone_join_requests SET status = $3, decided_by = $4, decided_at = now() WHERE id = $1 AND zone_id = $2`,
    [requestId, zoneId, nextStatus, actorId],
  );
  if (decision === "approve") {
    await client.query(
      `INSERT INTO zone_members (zone_id, user_id, role) VALUES ($1, $2, 'member')
       ON CONFLICT (zone_id, user_id) DO NOTHING`,
      [zoneId, row.user_id],
    );
  }
  await writeAudit(client, {
    actorUserId: actorId,
    action: `zone.join_request_${nextStatus}`,
    entityType: "zone_join_request",
    entityId: requestId,
    metadata: { zoneId, userId: row.user_id },
  });
  await enqueueOutbox(client, `zone.join_request_${nextStatus}`, {
    zoneId,
    userId: row.user_id,
    requestId,
  });
  return { requestId, userId: row.user_id, status: nextStatus };
}

export async function cancelJoinRequest(
  client: PoolClient,
  requestId: string,
  userId: string,
): Promise<void> {
  const result = await client.query(
    `UPDATE zone_join_requests SET status = 'cancelled', decided_by = $2, decided_at = now()
     WHERE id = $1 AND user_id = $2 AND status = 'pending'`,
    [requestId, userId],
  );
  if ((result.rowCount ?? 0) === 0) {
    throw new NotFoundError("Join request not found.");
  }
}

export async function transferOwnershipRows(
  client: PoolClient,
  zoneId: string,
  fromUserId: string,
  toUserId: string,
): Promise<void> {
  // Demote the old owner first: the partial unique index allows only one owner per Zone.
  await client.query(
    "UPDATE zone_members SET role = 'leader' WHERE zone_id = $1 AND user_id = $2 AND role = 'owner'",
    [zoneId, fromUserId],
  );
  await client.query("UPDATE zone_members SET role = 'owner' WHERE zone_id = $1 AND user_id = $2", [
    zoneId,
    toUserId,
  ]);
  await client.query("UPDATE zones SET owner_id = $2 WHERE id = $1", [zoneId, toUserId]);
  await writeAudit(client, {
    actorUserId: fromUserId,
    action: "zone.ownership_transferred",
    entityType: "zone",
    entityId: zoneId,
    metadata: { fromUserId, toUserId },
  });
  await enqueueOutbox(client, "zone.ownership_transferred", { zoneId, fromUserId, toUserId });
}

export async function markZoneArchived(
  client: PoolClient,
  zoneId: string,
  actorId: string,
): Promise<void> {
  await client.query(
    "UPDATE zones SET archived_at = now(), archived_by = $2 WHERE id = $1 AND archived_at IS NULL",
    [zoneId, actorId],
  );
  await writeAudit(client, {
    actorUserId: actorId,
    action: "zone.archived",
    entityType: "zone",
    entityId: zoneId,
    metadata: {},
  });
  await enqueueOutbox(client, "zone.archived", { zoneId, archivedBy: actorId });
}

export async function markZoneRestored(
  client: PoolClient,
  zoneId: string,
  actorId: string,
): Promise<void> {
  await client.query(
    "UPDATE zones SET archived_at = NULL, archived_by = NULL WHERE id = $1 AND archived_at IS NOT NULL",
    [zoneId],
  );
  await writeAudit(client, {
    actorUserId: actorId,
    action: "zone.restored",
    entityType: "zone",
    entityId: zoneId,
    metadata: {},
  });
}

export async function markZoneSoftDeleted(
  client: PoolClient,
  zoneId: string,
  actorId: string,
): Promise<void> {
  await client.query(
    `UPDATE zones
     SET deleted_at = now(), deleted_by = $2, archived_at = COALESCE(archived_at, now()),
         archived_by = COALESCE(archived_by, $2)
     WHERE id = $1 AND deleted_at IS NULL`,
    [zoneId, actorId],
  );
  // Revoke outstanding invites so the link cannot be used after deletion.
  await client.query(
    "UPDATE zone_invites SET revoked_at = now() WHERE zone_id = $1 AND revoked_at IS NULL AND accepted_at IS NULL",
    [zoneId],
  );
  await writeAudit(client, {
    actorUserId: actorId,
    action: "zone.soft_deleted",
    entityType: "zone",
    entityId: zoneId,
    metadata: {},
  });
  await enqueueOutbox(client, "zone.deleted", { zoneId, deletedBy: actorId });
}

export async function isZoneMuted(userId: string, zoneId: string): Promise<boolean> {
  const result = await query<{ exists: boolean }>(
    "SELECT EXISTS (SELECT 1 FROM mutes WHERE user_id = $1 AND target_type = 'zone' AND zone_id = $2) AS exists",
    [userId, zoneId],
  );
  return result.rows[0]?.exists === true;
}

export async function findUserForInviteOrRequest(
  userId: string,
): Promise<{ id: string; username: string | null } | null> {
  const result = await query<{ id: string; username: string | null }>(
    "SELECT id, username FROM users WHERE id = $1 AND onboarded_at IS NOT NULL",
    [userId],
  );
  return result.rows[0] ?? null;
}

export { withTransaction };

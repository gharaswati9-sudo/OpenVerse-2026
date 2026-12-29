import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db";
import { encodeGeohash } from "@/lib/maps/geo";
import { enqueueOutbox, writeAudit } from "@/modules/shared/events";
import type {
  AccessibilityKey,
  ActivityFormat,
  VenueVisibility,
} from "@/modules/activities/policy";
import type { ZoneRole, ZoneVisibility } from "@/modules/zones/policy";

export interface ActivityRow {
  id: string;
  zone_id: string;
  created_by: string;
  title: string;
  description: string;
  format: ActivityFormat;
  start_at: Date | string;
  end_at: Date | string;
  timezone: string;
  host_label: string | null;
  capacity: number | null;
  eligibility: string | null;
  category: string;
  accessibility: string[];
  safety_notes: string;
  cancellation_policy: string;
  venue_visibility: VenueVisibility;
  status: "published" | "cancelled";
  cancelled_at: Date | string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  area_label: string | null;
  country_code: string | null;
  lat_coarse: string | number | null;
  lng_coarse: string | number | null;
  geohash: string | null;
  exact_venue_name: string | null;
  exact_venue_address: string | null;
  exact_venue_notes: string | null;
  online_join_url: string | null;
  zone_slug: string;
  zone_name: string;
  zone_visibility: ZoneVisibility;
  zone_owner_id: string;
  zone_deleted_at: Date | string | null;
  zone_archived_at: Date | string | null;
  host_username: string | null;
  host_display_name: string | null;
  host_image: string | null;
  going_count: number;
  viewer_zone_role: ZoneRole | null;
  viewer_rsvp: "going" | "cancelled" | null;
}

export interface ActivityParticipantRow {
  user_id: string;
  username: string | null;
  display_name: string | null;
  image: string | null;
  rsvp_created_at: Date | string;
  attended: boolean | null;
  marked_at: Date | string | null;
}

export interface LockedActivityRow {
  id: string;
  zone_id: string;
  created_by: string;
  status: "published" | "cancelled";
  start_at: Date | string;
  end_at: Date | string;
  capacity: number | null;
  zone_visibility: ZoneVisibility;
  zone_owner_id: string;
  zone_deleted_at: Date | string | null;
}

function activitySelect(viewerPlaceholder: string): string {
  return `
    SELECT a.id, a.zone_id, a.created_by, a.title, a.description, a.format, a.start_at, a.end_at,
           a.timezone, a.host_label, a.capacity, a.eligibility, a.category, a.accessibility,
           a.safety_notes, a.cancellation_policy, a.venue_visibility, a.status, a.cancelled_at,
           a.cancelled_by, a.cancel_reason, a.created_at, a.updated_at,
           al.area_label, al.country_code, al.lat_coarse, al.lng_coarse, al.geohash,
           al.exact_venue_name, al.exact_venue_address, al.exact_venue_notes, al.online_join_url,
           z.slug AS zone_slug, z.name AS zone_name, z.visibility AS zone_visibility,
           z.owner_id AS zone_owner_id, z.deleted_at AS zone_deleted_at, z.archived_at AS zone_archived_at,
           hu.username AS host_username, hu.display_name AS host_display_name, hu.image AS host_image,
           (SELECT COUNT(*)::int FROM activity_rsvps r WHERE r.activity_id = a.id AND r.status = 'going') AS going_count,
           vm.role AS viewer_zone_role,
           (SELECT r2.status FROM activity_rsvps r2 WHERE r2.activity_id = a.id AND r2.user_id = ${viewerPlaceholder}) AS viewer_rsvp
    FROM activities a
    JOIN zones z ON z.id = a.zone_id
    JOIN users hu ON hu.id = a.created_by
    LEFT JOIN activity_locations al ON al.activity_id = a.id
    LEFT JOIN zone_members vm ON vm.zone_id = a.zone_id AND vm.user_id = ${viewerPlaceholder}
  `;
}

const MUTE_AND_BLOCK_FILTER = (viewer: string) => `
  NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.blocker_id = ${viewer} AND (b.blocked_id = a.created_by OR b.blocked_id = z.owner_id))
       OR ((b.blocker_id = a.created_by OR b.blocker_id = z.owner_id) AND b.blocked_id = ${viewer})
  )
  AND NOT EXISTS (
    SELECT 1 FROM mutes m
    WHERE m.user_id = ${viewer}
      AND ((m.target_type = 'zone' AND m.zone_id = z.id)
        OR (m.target_type = 'category' AND lower(m.category) = lower(a.category)))
  )
`;

export async function findActivityRow(id: string, viewerId: string): Promise<ActivityRow | null> {
  const result = await query<ActivityRow>(`${activitySelect("$2")} WHERE a.id = $1`, [
    id,
    viewerId,
  ]);
  return result.rows[0] ?? null;
}

export async function listUpcomingPublicActivities(params: {
  viewerId: string;
  zoneId?: string;
  cursor: { startAt: string; id: string } | null;
  limit: number;
}): Promise<ActivityRow[]> {
  const values: unknown[] = [params.viewerId];
  const conditions: string[] = [
    "z.visibility = 'public'",
    "z.deleted_at IS NULL",
    "z.archived_at IS NULL",
    "a.status = 'published'",
    "a.end_at > now()",
    MUTE_AND_BLOCK_FILTER("$1"),
  ];
  if (params.zoneId) {
    values.push(params.zoneId);
    conditions.push(`a.zone_id = $${values.length}`);
  }
  if (params.cursor) {
    values.push(params.cursor.startAt, params.cursor.id);
    conditions.push(
      `(a.start_at, a.id) > ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
    );
  }
  values.push(params.limit);
  const result = await query<ActivityRow>(
    `${activitySelect("$1")}
     WHERE ${conditions.join(" AND ")}
     ORDER BY a.start_at ASC, a.id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows;
}

export async function listZoneUpcomingActivities(params: {
  viewerId: string;
  zoneId: string;
  cursor: { startAt: string; id: string } | null;
  limit: number;
}): Promise<ActivityRow[]> {
  const values: unknown[] = [params.viewerId, params.zoneId];
  const conditions: string[] = [
    "a.zone_id = $2",
    "z.deleted_at IS NULL",
    "a.status = 'published'",
    "a.end_at > now()",
    "NOT EXISTS (SELECT 1 FROM mutes m WHERE m.user_id = $1 AND m.target_type = 'zone' AND m.zone_id = z.id)",
  ];
  if (params.cursor) {
    values.push(params.cursor.startAt, params.cursor.id);
    conditions.push(
      `(a.start_at, a.id) > ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
    );
  }
  values.push(params.limit);
  const result = await query<ActivityRow>(
    `${activitySelect("$1")}
     WHERE ${conditions.join(" AND ")}
     ORDER BY a.start_at ASC, a.id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows;
}

export async function listMyUpcomingActivities(params: {
  viewerId: string;
  cursor: { startAt: string; id: string } | null;
  limit: number;
}): Promise<ActivityRow[]> {
  const values: unknown[] = [params.viewerId];
  const conditions: string[] = [
    "z.deleted_at IS NULL",
    "(z.visibility IN ('public', 'unlisted') OR vm.role IS NOT NULL)",
    "a.end_at > now()",
    `EXISTS (
       SELECT 1 FROM activity_rsvps mine
       WHERE mine.activity_id = a.id AND mine.user_id = $1 AND mine.status = 'going'
     )`,
    `NOT EXISTS (
       SELECT 1 FROM blocks b
       WHERE (b.blocker_id = $1 AND (b.blocked_id = a.created_by OR b.blocked_id = z.owner_id))
          OR ((b.blocker_id = a.created_by OR b.blocker_id = z.owner_id) AND b.blocked_id = $1)
     )`,
  ];
  if (params.cursor) {
    values.push(params.cursor.startAt, params.cursor.id);
    conditions.push(
      `(a.start_at, a.id) > ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
    );
  }
  values.push(params.limit);
  const result = await query<ActivityRow>(
    `${activitySelect("$1")}
     WHERE ${conditions.join(" AND ")}
     ORDER BY a.start_at ASC, a.id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Create / cancel
// ---------------------------------------------------------------------------

export interface NewActivityRow {
  zoneId: string;
  createdBy: string;
  title: string;
  description: string;
  format: ActivityFormat;
  startAt: string;
  endAt: string;
  timezone: string;
  hostLabel: string | null;
  capacity: number | null;
  eligibility: string | null;
  category: string;
  accessibility: AccessibilityKey[];
  safetyNotes: string;
  cancellationPolicy: string;
  venueVisibility: VenueVisibility;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number | null;
  lngCoarse: number | null;
  exactVenueName: string | null;
  exactVenueAddress: string | null;
  exactVenueNotes: string | null;
  onlineJoinUrl: string | null;
}

export async function insertActivity(client: PoolClient, input: NewActivityRow): Promise<string> {
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO activities
       (zone_id, created_by, title, description, format, start_at, end_at, timezone, host_label,
        capacity, eligibility, category, accessibility, safety_notes, cancellation_policy, venue_visibility)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::text[], $14, $15, $16)
     RETURNING id`,
    [
      input.zoneId,
      input.createdBy,
      input.title,
      input.description,
      input.format,
      input.startAt,
      input.endAt,
      input.timezone,
      input.hostLabel,
      input.capacity,
      input.eligibility,
      input.category,
      input.accessibility,
      input.safetyNotes,
      input.cancellationPolicy,
      input.venueVisibility,
    ],
  );
  const id = inserted.rows[0]?.id;
  if (!id) throw new Error("Activity insert returned no row");
  const geohash =
    input.latCoarse !== null && input.lngCoarse !== null
      ? encodeGeohash(input.latCoarse, input.lngCoarse, 4)
      : null;
  await client.query(
    `INSERT INTO activity_locations
       (activity_id, area_label, country_code, lat_coarse, lng_coarse, geohash,
        exact_venue_name, exact_venue_address, exact_venue_notes, online_join_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      input.areaLabel,
      input.countryCode,
      input.latCoarse,
      input.lngCoarse,
      geohash,
      input.exactVenueName,
      input.exactVenueAddress,
      input.exactVenueNotes,
      input.onlineJoinUrl,
    ],
  );
  await writeAudit(client, {
    actorUserId: input.createdBy,
    action: "activity.created",
    entityType: "activity",
    entityId: id,
    metadata: {
      zoneId: input.zoneId,
      format: input.format,
      venueVisibility: input.venueVisibility,
      capacity: input.capacity,
    },
  });
  await enqueueOutbox(client, "activity.created", {
    activityId: id,
    zoneId: input.zoneId,
    createdBy: input.createdBy,
  });
  return id;
}

export async function lockActivity(
  client: PoolClient,
  activityId: string,
): Promise<LockedActivityRow | null> {
  const result = await client.query<LockedActivityRow>(
    `SELECT a.id, a.zone_id, a.created_by, a.status, a.start_at, a.end_at, a.capacity,
            z.visibility AS zone_visibility, z.owner_id AS zone_owner_id, z.deleted_at AS zone_deleted_at
     FROM activities a
     JOIN zones z ON z.id = a.zone_id
     WHERE a.id = $1
     FOR UPDATE OF a`,
    [activityId],
  );
  return result.rows[0] ?? null;
}

export async function cancelActivityRow(
  client: PoolClient,
  activityId: string,
  actorId: string,
  reason: string,
): Promise<boolean> {
  const result = await client.query<{ id: string }>(
    `UPDATE activities
     SET status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = $3
     WHERE id = $1 AND status = 'published'
     RETURNING id`,
    [activityId, actorId, reason],
  );
  if (result.rows.length === 0) return false;
  await writeAudit(client, {
    actorUserId: actorId,
    action: "activity.cancelled",
    entityType: "activity",
    entityId: activityId,
    metadata: { reason, cancelledBy: actorId },
  });
  await enqueueOutbox(client, "activity.cancelled", { activityId, reason, cancelledBy: actorId });
  return true;
}

// ---------------------------------------------------------------------------
// RSVP and attendance
// ---------------------------------------------------------------------------

export async function getRsvpForUpdate(
  client: PoolClient,
  activityId: string,
  userId: string,
): Promise<{ status: "going" | "cancelled" } | null> {
  const result = await client.query<{ status: "going" | "cancelled" }>(
    "SELECT status FROM activity_rsvps WHERE activity_id = $1 AND user_id = $2 FOR UPDATE",
    [activityId, userId],
  );
  return result.rows[0] ?? null;
}

export async function countGoingRsvps(client: PoolClient, activityId: string): Promise<number> {
  const result = await client.query<{ count: number }>(
    "SELECT COUNT(*)::int AS count FROM activity_rsvps WHERE activity_id = $1 AND status = 'going'",
    [activityId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function declineInvitation(client: PoolClient, activityId: string, userId: string) {
  await client.query(
    `INSERT INTO activity_rsvps (activity_id, user_id, status, cancelled_at)
     VALUES ($1, $2, 'cancelled', now())
     ON CONFLICT (activity_id, user_id) DO NOTHING`,
    [activityId, userId],
  );
}

export async function setRsvpGoing(
  client: PoolClient,
  activityId: string,
  userId: string,
): Promise<void> {
  await client.query(
    `INSERT INTO activity_rsvps (activity_id, user_id, status)
     VALUES ($1, $2, 'going')
     ON CONFLICT (activity_id, user_id)
     DO UPDATE SET status = 'going', cancelled_at = NULL, updated_at = now()`,
    [activityId, userId],
  );
}

export async function setRsvpCancelled(
  client: PoolClient,
  activityId: string,
  userId: string,
): Promise<boolean> {
  const result = await client.query(
    `UPDATE activity_rsvps
     SET status = 'cancelled', cancelled_at = now(), updated_at = now()
     WHERE activity_id = $1 AND user_id = $2 AND status = 'going'`,
    [activityId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function getViewerZoneRole(
  client: PoolClient,
  zoneId: string,
  userId: string,
): Promise<ZoneRole | null> {
  const result = await client.query<{ role: ZoneRole }>(
    "SELECT role FROM zone_members WHERE zone_id = $1 AND user_id = $2",
    [zoneId, userId],
  );
  return result.rows[0]?.role ?? null;
}

export async function listParticipants(activityId: string): Promise<ActivityParticipantRow[]> {
  const result = await query<ActivityParticipantRow>(
    `SELECT r.user_id, u.username, u.display_name, u.image, r.created_at AS rsvp_created_at,
            aa.attended, aa.marked_at
     FROM activity_rsvps r
     JOIN users u ON u.id = r.user_id
     LEFT JOIN activity_attendance aa ON aa.activity_id = r.activity_id AND aa.user_id = r.user_id
     WHERE r.activity_id = $1 AND r.status = 'going'
     ORDER BY r.created_at ASC, r.user_id ASC`,
    [activityId],
  );
  return result.rows;
}

export async function markAttendanceRow(
  client: PoolClient,
  activityId: string,
  userId: string,
  attended: boolean,
  markedBy: string,
): Promise<void> {
  await client.query(
    `INSERT INTO activity_attendance (activity_id, user_id, marked_by, attended, marked_at)
     VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (activity_id, user_id)
     DO UPDATE SET attended = EXCLUDED.attended, marked_by = EXCLUDED.marked_by, marked_at = now()`,
    [activityId, userId, markedBy, attended],
  );
  await writeAudit(client, {
    actorUserId: markedBy,
    action: "activity.attendance_marked",
    entityType: "activity",
    entityId: activityId,
    metadata: { userId, attended },
  });
}

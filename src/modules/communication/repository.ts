import "server-only";
import type { PoolClient } from "pg";
import { query, withTransaction } from "@/lib/db";
import type {
  NotificationFilter,
  NotificationType,
  ZonePostKind,
  ZonePostStatus,
} from "@/modules/communication/policy";
import type { ZoneRole, ZoneVisibility } from "@/modules/zones/policy";

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toIsoRequired(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export interface ZoneAccessRow {
  id: string;
  name: string;
  slug: string;
  visibility: ZoneVisibility;
  archived: boolean;
  deleted: boolean;
  ownerId: string;
  viewerRole: ZoneRole | null;
}

export async function findZoneAccessBySlug(
  slug: string,
  viewerId: string,
): Promise<ZoneAccessRow | null> {
  const result = await query<{
    id: string;
    name: string;
    slug: string;
    visibility: ZoneVisibility;
    archived_at: Date | string | null;
    deleted_at: Date | string | null;
    owner_id: string;
    viewer_role: ZoneRole | null;
  }>(
    `SELECT z.id, z.name, z.slug, z.visibility, z.archived_at, z.deleted_at, z.owner_id,
            zm.role AS viewer_role
     FROM zones z
     LEFT JOIN zone_members zm ON zm.zone_id = z.id AND zm.user_id = $2
     WHERE z.slug = $1`,
    [slug, viewerId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    visibility: row.visibility,
    archived: Boolean(row.archived_at),
    deleted: Boolean(row.deleted_at),
    ownerId: row.owner_id,
    viewerRole: row.viewer_role,
  };
}

export async function findPlatformRole(userId: string): Promise<string | null> {
  const result = await query<{ platform_role: string }>(
    "SELECT platform_role FROM users WHERE id = $1",
    [userId],
  );
  return result.rows[0]?.platform_role ?? null;
}

export interface PostRecord {
  id: string;
  zoneId: string;
  zoneSlug: string;
  zoneName: string;
  zoneVisibility: ZoneVisibility;
  zoneArchived: boolean;
  zoneOwnerId: string;
  viewerRole: ZoneRole | null;
  authorId: string;
  authorUsername: string | null;
  authorDisplayName: string;
  authorImage: string | null;
  kind: ZonePostKind;
  status: ZonePostStatus;
  pinned: boolean;
  title: string;
  body: string;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

interface PostRow {
  id: string;
  zone_id: string;
  zone_slug: string;
  zone_name: string;
  zone_visibility: ZoneVisibility;
  zone_archived_at: Date | string | null;
  zone_owner_id: string;
  viewer_role: ZoneRole | null;
  author_id: string;
  author_username: string | null;
  author_display_name: string | null;
  author_image: string | null;
  kind: ZonePostKind;
  status: ZonePostStatus;
  pinned: boolean;
  title: string;
  body: string;
  comment_count: number;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapPostRow(row: PostRow): PostRecord {
  return {
    id: row.id,
    zoneId: row.zone_id,
    zoneSlug: row.zone_slug,
    zoneName: row.zone_name,
    zoneVisibility: row.zone_visibility,
    zoneArchived: Boolean(row.zone_archived_at),
    zoneOwnerId: row.zone_owner_id,
    viewerRole: row.viewer_role,
    authorId: row.author_id,
    authorUsername: row.author_username,
    authorDisplayName: row.author_display_name ?? row.author_username ?? "Zonbify member",
    authorImage: row.author_image,
    kind: row.kind,
    status: row.status,
    pinned: row.pinned,
    title: row.title,
    body: row.body,
    commentCount: Number(row.comment_count ?? 0),
    createdAt: toIsoRequired(row.created_at),
    updatedAt: toIsoRequired(row.updated_at),
  };
}

const POST_SELECT = `
  SELECT p.id, p.zone_id, z.slug AS zone_slug, z.name AS zone_name,
         z.visibility AS zone_visibility, z.archived_at AS zone_archived_at,
         z.owner_id AS zone_owner_id, vm.role AS viewer_role,
         p.author_id, u.username AS author_username, u.display_name AS author_display_name,
         u.image AS author_image, p.kind, p.status, p.pinned, p.title, p.body,
         p.created_at, p.updated_at,
         (SELECT COUNT(*)::int FROM comments c
           WHERE c.post_id = p.id AND c.status = 'published') AS comment_count
  FROM zone_posts p
  JOIN zones z ON z.id = p.zone_id
  JOIN users u ON u.id = p.author_id
  LEFT JOIN zone_members vm ON vm.zone_id = p.zone_id AND vm.user_id = $VIEWER
`;

function postSelectForViewer(viewerParam: string): string {
  return POST_SELECT.replaceAll("$VIEWER", viewerParam);
}

export interface PostCursor {
  pinned: boolean;
  createdAt: string;
  id: string;
}

export async function listZonePosts(params: {
  zoneId: string;
  viewerId: string;
  cursor: PostCursor | null;
  limit: number;
}): Promise<PostRecord[]> {
  const values: unknown[] = [params.viewerId, params.zoneId];
  const conditions: string[] = [
    "p.zone_id = $2",
    "p.status = 'published'",
    "z.deleted_at IS NULL",
    "u.deleted_at IS NULL",
    `NOT EXISTS (
       SELECT 1 FROM blocks b
       WHERE (b.blocker_id = $1 AND b.blocked_id = p.author_id)
          OR (b.blocker_id = p.author_id AND b.blocked_id = $1)
     )`,
  ];
  if (params.cursor) {
    const base = values.length + 1;
    values.push(params.cursor.pinned, params.cursor.createdAt, params.cursor.id);
    conditions.push(
      `(p.pinned, p.created_at, p.id) < ($${base}::boolean, $${base + 1}::timestamptz, $${base + 2}::uuid)`,
    );
  }
  values.push(params.limit);
  const result = await query<PostRow>(
    `${postSelectForViewer("$1")}
     WHERE ${conditions.join(" AND ")}
     ORDER BY p.pinned DESC, p.created_at DESC, p.id DESC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows.map(mapPostRow);
}

export async function findPostRow(postId: string, viewerId: string): Promise<PostRecord | null> {
  const result = await query<PostRow>(
    `${postSelectForViewer("$2")}
     WHERE p.id = $1
       AND p.status = 'published'
       AND z.deleted_at IS NULL
       AND u.deleted_at IS NULL
       AND (z.visibility IN ('public', 'unlisted') OR vm.role IS NOT NULL)
       AND NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = $2 AND b.blocked_id = p.author_id)
            OR (b.blocker_id = p.author_id AND b.blocked_id = $2)
       )`,
    [postId, viewerId],
  );
  const row = result.rows[0];
  return row ? mapPostRow(row) : null;
}

export interface LockedPostRow {
  id: string;
  zoneId: string;
  zoneName: string;
  zoneSlug: string;
  zoneVisibility: ZoneVisibility;
  zoneArchived: boolean;
  zoneOwnerId: string;
  viewerRole: ZoneRole | null;
  authorId: string;
  status: ZonePostStatus;
  title: string;
}

export async function lockPostForComment(
  client: PoolClient,
  postId: string,
  viewerId: string,
): Promise<LockedPostRow | null> {
  const result = await client.query<{
    id: string;
    zone_id: string;
    zone_name: string;
    zone_slug: string;
    zone_visibility: ZoneVisibility;
    zone_archived_at: Date | string | null;
    zone_owner_id: string;
    viewer_role: ZoneRole | null;
    author_id: string;
    status: ZonePostStatus;
    title: string;
  }>(
    `SELECT p.id, p.zone_id, z.name AS zone_name, z.slug AS zone_slug,
            z.visibility AS zone_visibility, z.archived_at AS zone_archived_at,
            z.owner_id AS zone_owner_id, vm.role AS viewer_role,
            p.author_id, p.status, p.title
     FROM zone_posts p
     JOIN zones z ON z.id = p.zone_id
     LEFT JOIN zone_members vm ON vm.zone_id = p.zone_id AND vm.user_id = $2
     WHERE p.id = $1 AND z.deleted_at IS NULL
     FOR UPDATE OF p`,
    [postId, viewerId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneSlug: row.zone_slug,
    zoneVisibility: row.zone_visibility,
    zoneArchived: Boolean(row.zone_archived_at),
    zoneOwnerId: row.zone_owner_id,
    viewerRole: row.viewer_role,
    authorId: row.author_id,
    status: row.status,
    title: row.title,
  };
}

export async function insertPost(
  client: PoolClient,
  input: {
    zoneId: string;
    authorId: string;
    kind: ZonePostKind;
    title: string;
    body: string;
  },
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO zone_posts (zone_id, author_id, kind, title, body)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [input.zoneId, input.authorId, input.kind, input.title, input.body],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error("Post insert returned no row");
  return id;
}

export async function removePostRow(userId: string, postId: string): Promise<boolean> {
  const result = await query(
    `UPDATE zone_posts
     SET status = 'removed'
     WHERE id = $1 AND author_id = $2 AND status = 'published'`,
    [postId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export interface CommentRecord {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string | null;
  authorDisplayName: string;
  authorImage: string | null;
  body: string;
  createdAt: string;
}

interface CommentRow {
  id: string;
  post_id: string;
  author_id: string;
  author_username: string | null;
  author_display_name: string | null;
  author_image: string | null;
  body: string;
  created_at: Date | string;
}

function mapCommentRow(row: CommentRow): CommentRecord {
  return {
    id: row.id,
    postId: row.post_id,
    authorId: row.author_id,
    authorUsername: row.author_username,
    authorDisplayName: row.author_display_name ?? row.author_username ?? "Zonbify member",
    authorImage: row.author_image,
    body: row.body,
    createdAt: toIsoRequired(row.created_at),
  };
}

export interface CommentCursor {
  createdAt: string;
  id: string;
}

const COMMENT_SELECT = `
  SELECT c.id, c.post_id, c.author_id, u.username AS author_username,
         u.display_name AS author_display_name, u.image AS author_image,
         c.body, c.created_at
  FROM comments c
  JOIN users u ON u.id = c.author_id
`;

export async function listComments(params: {
  postId: string;
  viewerId: string;
  cursor: CommentCursor | null;
  limit: number;
}): Promise<CommentRecord[]> {
  const values: unknown[] = [params.postId, params.viewerId];
  const conditions: string[] = [
    "c.post_id = $1",
    "c.status = 'published'",
    "u.deleted_at IS NULL",
    `NOT EXISTS (
       SELECT 1 FROM blocks b
       WHERE (b.blocker_id = $2 AND b.blocked_id = c.author_id)
          OR (b.blocker_id = c.author_id AND b.blocked_id = $2)
     )`,
  ];
  if (params.cursor) {
    const base = values.length + 1;
    values.push(params.cursor.createdAt, params.cursor.id);
    conditions.push(`(c.created_at, c.id) > ($${base}::timestamptz, $${base + 1}::uuid)`);
  }
  values.push(params.limit);
  const result = await query<CommentRow>(
    `${COMMENT_SELECT}
     WHERE ${conditions.join(" AND ")}
     ORDER BY c.created_at ASC, c.id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows.map(mapCommentRow);
}

export async function insertComment(
  client: PoolClient,
  input: { postId: string; authorId: string; body: string },
): Promise<CommentRecord> {
  const result = await client.query<CommentRow>(
    `WITH inserted AS (
       INSERT INTO comments (post_id, author_id, body)
       VALUES ($1, $2, $3)
       RETURNING id, post_id, author_id, body, created_at
     )
     SELECT i.id, i.post_id, i.author_id, u.username AS author_username,
            u.display_name AS author_display_name, u.image AS author_image,
            i.body, i.created_at
     FROM inserted i
     JOIN users u ON u.id = i.author_id`,
    [input.postId, input.authorId, input.body],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Comment insert returned no row");
  return mapCommentRow(row);
}

export async function removeCommentRow(userId: string, commentId: string): Promise<boolean> {
  const result = await query(
    `UPDATE comments
     SET status = 'removed'
     WHERE id = $1 AND author_id = $2 AND status = 'published'`,
    [commentId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Activity feed
// ---------------------------------------------------------------------------

export interface FeedCursor {
  priority: number;
  sortAt: string;
  id: string;
}

export interface FeedRow {
  priority: number;
  sort_at: Date | string;
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string;
  zone_id: string | null;
  zone_name: string | null;
  zone_slug: string | null;
  actor_username: string | null;
  actor_display_name: string | null;
  actor_image: string | null;
  pinned: boolean;
  event_at: Date | string | null;
}

const ZONE_ACCESS_FILTER = `
  z.deleted_at IS NULL
  AND z.archived_at IS NULL
  AND (
    z.visibility = 'public'
    OR EXISTS (
      SELECT 1 FROM zone_members zm_acc
      WHERE zm_acc.zone_id = z.id AND zm_acc.user_id = $1
    )
  )
  AND NOT EXISTS (
    SELECT 1 FROM mutes mute
    WHERE mute.user_id = $1
      AND (
        (mute.target_type = 'zone' AND mute.zone_id = z.id)
        OR (mute.target_type = 'category' AND lower(mute.category) = lower(z.category))
      )
  )
`;

export async function listFeedRows(params: {
  viewerId: string;
  cursor: FeedCursor | null;
  limit: number;
}): Promise<FeedRow[]> {
  const values: unknown[] = [params.viewerId];
  let cursorCondition = "";
  if (params.cursor) {
    const base = values.length + 1;
    values.push(params.cursor.priority, params.cursor.sortAt, params.cursor.id);
    cursorCondition = `
      WHERE feed.priority > $${base}
         OR (feed.priority = $${base} AND (feed.sort_at, feed.id) < ($${base + 1}::timestamptz, $${base + 2}::uuid))
    `;
  }
  values.push(params.limit);

  const sql = `
    SELECT * FROM (
      SELECT
        CASE
          WHEN p.pinned AND p.kind = 'announcement' THEN 0
          WHEN p.kind = 'announcement' THEN 1
          WHEN p.kind = 'update' THEN 5
          ELSE 7
        END::int AS priority,
        p.created_at AS sort_at,
        p.id AS id,
        (CASE WHEN p.kind = 'announcement' THEN 'announcement'
              WHEN p.kind = 'update' THEN 'update'
              ELSE 'discussion' END)::text AS kind,
        p.title AS title,
        left(p.body, 280) AS body,
        ('/zones/' || z.slug || '/discussions#post-' || p.id::text) AS href,
        z.id AS zone_id,
        z.name AS zone_name,
        z.slug AS zone_slug,
        u.username AS actor_username,
        COALESCE(NULLIF(u.display_name, ''), u.username, 'Zonbify member') AS actor_display_name,
        u.image AS actor_image,
        p.pinned AS pinned,
        NULL::timestamptz AS event_at
      FROM zone_posts p
      JOIN zones z ON z.id = p.zone_id
      JOIN users u ON u.id = p.author_id
      WHERE p.status = 'published'
        AND p.kind IN ('announcement', 'discussion', 'update')
        AND u.deleted_at IS NULL
        AND ${ZONE_ACCESS_FILTER}
        AND NOT EXISTS (
          SELECT 1 FROM blocks blk
          WHERE (blk.blocker_id = $1 AND (blk.blocked_id = p.author_id OR blk.blocked_id = z.owner_id))
             OR ((blk.blocker_id = p.author_id OR blk.blocker_id = z.owner_id) AND blk.blocked_id = $1)
        )

      UNION ALL

      SELECT
        2::int AS priority,
        a.created_at AS sort_at,
        a.id AS id,
        'activity'::text AS kind,
        a.title AS title,
        left(a.description, 280) AS body,
        ('/activities/' || a.id::text) AS href,
        z.id AS zone_id,
        z.name AS zone_name,
        z.slug AS zone_slug,
        u.username AS actor_username,
        COALESCE(NULLIF(u.display_name, ''), u.username, 'Zonbify member') AS actor_display_name,
        u.image AS actor_image,
        false AS pinned,
        a.start_at AS event_at
      FROM activities a
      JOIN zones z ON z.id = a.zone_id
      JOIN users u ON u.id = a.created_by
      WHERE a.status = 'published'
        AND a.end_at >= now() - interval '30 days'
        AND u.deleted_at IS NULL
        AND ${ZONE_ACCESS_FILTER}
        AND NOT EXISTS (
          SELECT 1 FROM blocks blk
          WHERE (blk.blocker_id = $1 AND (blk.blocked_id = a.created_by OR blk.blocked_id = z.owner_id))
             OR ((blk.blocker_id = a.created_by OR blk.blocker_id = z.owner_id) AND blk.blocked_id = $1)
        )

      UNION ALL

      SELECT
        3::int AS priority,
        COALESCE(q.published_at, q.created_at) AS sort_at,
        q.id AS id,
        'quest'::text AS kind,
        q.title AS title,
        left(q.goal, 280) AS body,
        ('/quests/' || q.id::text) AS href,
        z.id AS zone_id,
        z.name AS zone_name,
        z.slug AS zone_slug,
        u.username AS actor_username,
        COALESCE(NULLIF(u.display_name, ''), u.username, 'Zonbify member') AS actor_display_name,
        u.image AS actor_image,
        false AS pinned,
        q.submission_deadline AS event_at
      FROM quest_instances q
      JOIN zones z ON z.id = q.zone_id
      JOIN users u ON u.id = q.created_by
      WHERE q.status IN ('published', 'open', 'in_progress', 'submissions_closed', 'review', 'voting', 'finalized')
        AND u.deleted_at IS NULL
        AND ${ZONE_ACCESS_FILTER}
        AND NOT EXISTS (
          SELECT 1 FROM blocks blk
          WHERE (blk.blocker_id = $1 AND (blk.blocked_id = q.created_by OR blk.blocked_id = z.owner_id))
             OR ((blk.blocker_id = q.created_by OR blk.blocker_id = z.owner_id) AND blk.blocked_id = $1)
        )

      UNION ALL

      SELECT
        4::int AS priority,
        COALESCE(s.submitted_at, s.created_at) AS sort_at,
        s.id AS id,
        'submission'::text AS kind,
        ('Submission: ' || s.title) AS title,
        left(COALESCE(NULLIF(s.text_content, ''), 'Evidence submitted for ' || q.title), 280) AS body,
        ('/quests/' || q.id::text) AS href,
        z.id AS zone_id,
        z.name AS zone_name,
        z.slug AS zone_slug,
        u.username AS actor_username,
        COALESCE(NULLIF(u.display_name, ''), u.username, 'Zonbify member') AS actor_display_name,
        u.image AS actor_image,
        false AS pinned,
        NULL::timestamptz AS event_at
      FROM quest_submissions s
      JOIN quest_instances q ON q.id = s.quest_instance_id
      JOIN zones z ON z.id = q.zone_id
      JOIN users u ON u.id = s.author_id
      WHERE s.status IN ('submitted', 'approved')
        AND q.status NOT IN ('draft', 'cancelled')
        AND u.deleted_at IS NULL
        AND ${ZONE_ACCESS_FILTER}
        AND NOT EXISTS (
          SELECT 1 FROM blocks blk
          WHERE (blk.blocker_id = $1 AND (blk.blocked_id = s.author_id OR blk.blocked_id = z.owner_id))
             OR ((blk.blocker_id = s.author_id OR blk.blocker_id = z.owner_id) AND blk.blocked_id = $1)
        )

      UNION ALL

      SELECT
        6::int AS priority,
        ba.awarded_at AS sort_at,
        ba.id AS id,
        'achievement'::text AS kind,
        ('Earned the ' || b.name || ' badge') AS title,
        b.description AS body,
        (CASE WHEN ba.user_id = $1 THEN '/profile' ELSE '/u/' || u.username END) AS href,
        NULL::uuid AS zone_id,
        NULL::text AS zone_name,
        NULL::text AS zone_slug,
        u.username AS actor_username,
        COALESCE(NULLIF(u.display_name, ''), u.username, 'Zonbify member') AS actor_display_name,
        u.image AS actor_image,
        false AS pinned,
        NULL::timestamptz AS event_at
      FROM badge_awards ba
      JOIN badges b ON b.id = ba.badge_id
      JOIN users u ON u.id = ba.user_id
      WHERE u.deleted_at IS NULL
        AND u.username IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM blocks blk
          WHERE (blk.blocker_id = $1 AND blk.blocked_id = ba.user_id)
             OR (blk.blocker_id = ba.user_id AND blk.blocked_id = $1)
        )
    ) feed
    ${cursorCondition}
    ORDER BY feed.priority ASC, feed.sort_at DESC, feed.id DESC
    LIMIT $${values.length}
  `;
  const result = await query<FeedRow>(sql, values);
  return result.rows;
}

// ---------------------------------------------------------------------------
// Notifications and preferences
// ---------------------------------------------------------------------------

export interface NotificationRecord {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath: string | null;
  data: unknown;
  readAt: string | null;
  createdAt: string;
}

interface NotificationRow {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  link_path: string | null;
  data: unknown;
  read_at: Date | string | null;
  created_at: Date | string;
}

function mapNotificationRow(row: NotificationRow): NotificationRecord {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    body: row.body,
    linkPath: row.link_path,
    data: row.data,
    readAt: toIso(row.read_at),
    createdAt: toIsoRequired(row.created_at),
  };
}

export interface NotificationCursor {
  createdAt: string;
  id: string;
}

const NOTIFICATION_SELECT = `
  SELECT n.id, n.user_id, n.type, n.title, n.body, n.link_path, n.data, n.read_at, n.created_at
  FROM notifications n
`;

export async function listNotificationRows(params: {
  userId: string;
  filter: NotificationFilter;
  cursor: NotificationCursor | null;
  limit: number;
}): Promise<NotificationRecord[]> {
  const values: unknown[] = [params.userId];
  const conditions: string[] = ["n.user_id = $1"];
  if (params.filter === "unread") conditions.push("n.read_at IS NULL");
  if (params.cursor) {
    const base = values.length + 1;
    values.push(params.cursor.createdAt, params.cursor.id);
    conditions.push(`(n.created_at, n.id) < ($${base}::timestamptz, $${base + 1}::uuid)`);
  }
  values.push(params.limit);
  const result = await query<NotificationRow>(
    `${NOTIFICATION_SELECT}
     WHERE ${conditions.join(" AND ")}
     ORDER BY n.created_at DESC, n.id DESC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows.map(mapNotificationRow);
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  const result = await query<{ count: number }>(
    "SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND read_at IS NULL",
    [userId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function markNotificationRow(
  userId: string,
  notificationId: string,
  read: boolean,
): Promise<NotificationRecord | null> {
  const result = await query<NotificationRow>(
    `UPDATE notifications
     SET read_at = CASE WHEN $3::boolean THEN COALESCE(read_at, now()) ELSE NULL END
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, type, title, body, link_path, data, read_at, created_at`,
    [notificationId, userId, read],
  );
  const row = result.rows[0];
  return row ? mapNotificationRow(row) : null;
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  const result = await query(
    `UPDATE notifications
     SET read_at = now()
     WHERE user_id = $1 AND read_at IS NULL`,
    [userId],
  );
  return result.rowCount ?? 0;
}

export async function getNotificationPreferences(
  userId: string,
): Promise<{ inApp: boolean; email: boolean }> {
  const result = await query<{ in_app: boolean; email: boolean }>(
    "SELECT in_app, email FROM notification_preferences WHERE user_id = $1",
    [userId],
  );
  const row = result.rows[0];
  return row ? { inApp: row.in_app, email: row.email } : { inApp: true, email: true };
}

export async function upsertNotificationPreferences(
  userId: string,
  input: { inApp: boolean; email: boolean },
): Promise<{ inApp: boolean; email: boolean }> {
  const result = await query<{ in_app: boolean; email: boolean }>(
    `INSERT INTO notification_preferences (user_id, in_app, email)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id)
     DO UPDATE SET in_app = EXCLUDED.in_app, email = EXCLUDED.email
     RETURNING in_app, email`,
    [userId, input.inApp, input.email],
  );
  const row = result.rows[0];
  return row ? { inApp: row.in_app, email: row.email } : input;
}

export interface NotificationTarget {
  userId: string;
  email: string | null;
  inApp: boolean;
  emailEnabled: boolean;
  displayName: string;
}

export async function findNotificationTargetWithClient(
  client: PoolClient,
  userId: string,
): Promise<NotificationTarget | null> {
  const result = await client.query<{
    id: string;
    email: string | null;
    in_app: boolean;
    email_enabled: boolean;
    display_name: string | null;
    username: string | null;
  }>(
    `SELECT u.id, u.email, COALESCE(np.in_app, true) AS in_app,
            COALESCE(np.email, true) AS email_enabled,
            u.display_name, u.username
     FROM users u
     LEFT JOIN notification_preferences np ON np.user_id = u.id
     WHERE u.id = $1 AND u.deleted_at IS NULL`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    userId: row.id,
    email: row.email,
    inApp: row.in_app,
    emailEnabled: row.email_enabled,
    displayName: row.display_name ?? row.username ?? "Zonbify member",
  };
}

export async function listZoneMemberNotificationTargets(
  client: PoolClient,
  zoneId: string,
  excludeUserId: string,
  limit: number,
): Promise<NotificationTarget[]> {
  const result = await client.query<{
    id: string;
    email: string | null;
    in_app: boolean;
    email_enabled: boolean;
    display_name: string | null;
    username: string | null;
  }>(
    `SELECT u.id, u.email, COALESCE(np.in_app, true) AS in_app,
            COALESCE(np.email, true) AS email_enabled,
            u.display_name, u.username
     FROM zone_members zm
     JOIN users u ON u.id = zm.user_id
     LEFT JOIN notification_preferences np ON np.user_id = u.id
     WHERE zm.zone_id = $1
       AND zm.user_id <> $2
       AND u.deleted_at IS NULL
       AND u.onboarded_at IS NOT NULL
     ORDER BY zm.joined_at ASC
     LIMIT $3`,
    [zoneId, excludeUserId, limit],
  );
  return result.rows.map((row) => ({
    userId: row.id,
    email: row.email,
    inApp: row.in_app,
    emailEnabled: row.email_enabled,
    displayName: row.display_name ?? row.username ?? "Zonbify member",
  }));
}

export async function insertNotification(
  client: PoolClient,
  input: {
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    linkPath?: string | null;
    data?: Record<string, unknown>;
  },
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO notifications (user_id, type, title, body, link_path, data)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     RETURNING id`,
    [
      input.userId,
      input.type,
      input.title,
      input.body,
      input.linkPath ?? null,
      JSON.stringify(input.data ?? {}),
    ],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error("Notification insert returned no row");
  return id;
}

export async function findUserEmailWithClient(
  client: PoolClient,
  userId: string,
): Promise<string | null> {
  const result = await client.query<{ email: string | null }>(
    "SELECT email FROM users WHERE id = $1 AND deleted_at IS NULL",
    [userId],
  );
  return result.rows[0]?.email ?? null;
}

export async function findUserDisplayNameWithClient(
  client: PoolClient,
  userId: string,
): Promise<string> {
  const result = await client.query<{ display_name: string | null; username: string | null }>(
    "SELECT display_name, username FROM users WHERE id = $1",
    [userId],
  );
  const row = result.rows[0];
  return row?.display_name ?? row?.username ?? "Zonbify member";
}

// ---------------------------------------------------------------------------
// Outbox worker queries
// ---------------------------------------------------------------------------

export interface OutboxJobRow {
  id: string;
  type: string;
  payload: unknown;
  attempts: number;
}

export async function claimOutboxJobs(limit: number): Promise<OutboxJobRow[]> {
  return withTransaction(async (client) => {
    const result = await client.query<OutboxJobRow & { payload: unknown }>(
      `SELECT id, type, payload, attempts
       FROM job_outbox
       WHERE (status = 'pending' AND available_at <= now())
          OR (status = 'processing' AND updated_at < now() - interval '10 minutes')
       ORDER BY available_at ASC, id ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED`,
      [limit],
    );
    const rows = result.rows;
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    await client.query("UPDATE job_outbox SET status = 'processing' WHERE id = ANY($1::uuid[])", [
      ids,
    ]);
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      payload: row.payload,
      attempts: Number(row.attempts ?? 0),
    }));
  });
}

export async function markOutboxDone(jobId: string): Promise<void> {
  await query(
    `UPDATE job_outbox
     SET status = 'done', processed_at = now(), last_error = NULL
     WHERE id = $1`,
    [jobId],
  );
}

export async function requeueOutboxJob(jobId: string): Promise<void> {
  await query(
    `UPDATE job_outbox
     SET status = 'pending', available_at = now()
     WHERE id = $1`,
    [jobId],
  );
}

export async function failOutboxAttempt(input: {
  jobId: string;
  error: string;
  retry: boolean;
  delaySeconds: number;
}): Promise<void> {
  if (input.retry) {
    await query(
      `UPDATE job_outbox
       SET status = 'pending',
           attempts = attempts + 1,
           available_at = now() + make_interval(secs => $3::double precision),
           last_error = $2
       WHERE id = $1`,
      [input.jobId, input.error, input.delaySeconds],
    );
    return;
  }
  await query(
    `UPDATE job_outbox
     SET status = 'failed', attempts = attempts + 1, last_error = $2
     WHERE id = $1`,
    [input.jobId, input.error],
  );
}

export interface EmailDeliveryRecord {
  id: string;
  status: "sent" | "failed" | "skipped";
  providerId: string | null;
}

export async function findEmailDelivery(
  idempotencyKey: string,
): Promise<EmailDeliveryRecord | null> {
  const result = await query<{
    id: string;
    status: "sent" | "failed" | "skipped";
    provider_id: string | null;
  }>(
    `SELECT id, status, provider_id
     FROM email_deliveries
     WHERE idempotency_key = $1`,
    [idempotencyKey],
  );
  const row = result.rows[0];
  return row ? { id: row.id, status: row.status, providerId: row.provider_id } : null;
}

export async function upsertEmailDelivery(input: {
  outboxId: string;
  userId: string | null;
  toEmail: string;
  template: string;
  status: "sent" | "failed" | "skipped";
  providerId: string | null;
  error: string | null;
  idempotencyKey: string;
}): Promise<void> {
  await query(
    `INSERT INTO email_deliveries
       (outbox_id, user_id, to_email, template, status, provider_id, error, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (idempotency_key)
     DO UPDATE SET
       outbox_id = EXCLUDED.outbox_id,
       user_id = EXCLUDED.user_id,
       to_email = EXCLUDED.to_email,
       template = EXCLUDED.template,
       status = EXCLUDED.status,
       provider_id = EXCLUDED.provider_id,
       error = EXCLUDED.error`,
    [
      input.outboxId,
      input.userId,
      input.toEmail,
      input.template,
      input.status,
      input.providerId,
      input.error,
      input.idempotencyKey,
    ],
  );
}

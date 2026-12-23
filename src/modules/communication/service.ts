import "server-only";
import { withTransaction } from "@/lib/db";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { cursorInt, cursorIsoDate, cursorUuid, decodeCursor, encodeCursor } from "@/lib/cursor";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { screenContentFields } from "@/modules/safety/content-policy";
import { hasBlockBetween, isBlockedEitherWay } from "@/modules/safety/repository";
import { isUserZoneRestricted } from "@/modules/moderation/repository";
import {
  allowedPostKinds,
  canCommentOnPost,
  canCreatePostKind,
  canViewZoneContent,
} from "@/modules/communication/policy";
import type { NotificationFilter, ZonePostKind } from "@/modules/communication/policy";
import {
  commentListQuerySchema,
  createCommentSchema,
  createPostSchema,
  feedQuerySchema,
  notificationListQuerySchema,
  notificationPreferencesSchema,
  outboxEmailPayloadSchema,
  postListQuerySchema,
  updateNotificationSchema,
} from "@/modules/communication/schema";
import type {
  CommentView,
  FeedItem,
  FeedItemKind,
  FeedListResult,
  NotificationListResult,
  NotificationPreferencesView,
  NotificationView,
  PostDetailView,
  ZonePostView,
} from "@/modules/communication/types";
import * as repository from "@/modules/communication/repository";
import type {
  CommentRecord,
  NotificationRecord,
  PostRecord,
} from "@/modules/communication/repository";
import { notifyUser, notifyZoneMembers } from "@/modules/communication/notifications";

function invalidInput(error: {
  flatten: () => { fieldErrors: Record<string, string[]> };
}): AppError {
  return new AppError(
    "INVALID_INPUT",
    "Check the highlighted fields.",
    422,
    error.flatten().fieldErrors,
  );
}

async function enforceRateLimit(key: string, policy: { limit: number; windowSeconds: number }) {
  const result = await consumeRateLimit(key, policy.limit, policy.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

function toIsoRequired(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toIsoOrNull(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function assertCleanContent(fields: Record<string, string | string[] | undefined>) {
  const failure = screenContentFields(fields);
  if (failure) {
    throw new AppError("PROHIBITED_CONTENT", failure.message, 422, {
      [failure.field]: [failure.message],
    });
  }
}

function excerpt(value: string, max = 200): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, Math.max(0, max - 3)).trimEnd()}...`;
}

function toPostView(record: PostRecord, viewerId: string): ZonePostView {
  return {
    id: record.id,
    zoneId: record.zoneId,
    zoneSlug: record.zoneSlug,
    zoneName: record.zoneName,
    kind: record.kind,
    pinned: record.pinned,
    title: record.title,
    body: record.body,
    author: {
      id: record.authorId,
      username: record.authorUsername,
      displayName: record.authorDisplayName,
      image: record.authorImage,
    },
    commentCount: record.commentCount,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    viewerCanRemove: record.authorId === viewerId,
  };
}

function toCommentView(record: CommentRecord, viewerId: string): CommentView {
  return {
    id: record.id,
    postId: record.postId,
    body: record.body,
    author: {
      id: record.authorId,
      username: record.authorUsername,
      displayName: record.authorDisplayName,
      image: record.authorImage,
    },
    createdAt: record.createdAt,
    viewerCanRemove: record.authorId === viewerId,
  };
}

function toNotificationView(record: NotificationRecord): NotificationView {
  const data =
    record.data && typeof record.data === "object" && !Array.isArray(record.data)
      ? (record.data as Record<string, unknown>)
      : {};
  return {
    id: record.id,
    type: record.type,
    title: record.title,
    body: record.body,
    linkPath: record.linkPath,
    data,
    readAt: record.readAt,
    createdAt: record.createdAt,
  };
}

interface ZoneAccess {
  id: string;
  name: string;
  slug: string;
  archived: boolean;
  ownerId: string;
  viewerRole: repository.ZoneAccessRow["viewerRole"];
}

async function resolveZoneAccess(userId: string, rawSlug: string): Promise<ZoneAccess> {
  let slug: string;
  try {
    slug = decodeURIComponent(rawSlug).trim().toLowerCase();
  } catch {
    throw new NotFoundError("Zone not found.");
  }
  if (!slug) throw new NotFoundError("Zone not found.");
  const zone = await repository.findZoneAccessBySlug(slug, userId);
  if (!zone || zone.deleted) throw new NotFoundError("Zone not found.");
  if (!canViewZoneContent(zone.visibility, Boolean(zone.viewerRole))) {
    throw new NotFoundError("Zone not found.");
  }
  if (zone.ownerId !== userId && (await hasBlockBetween(userId, zone.ownerId))) {
    throw new NotFoundError("Zone not found.");
  }
  return {
    id: zone.id,
    name: zone.name,
    slug: zone.slug,
    archived: zone.archived,
    ownerId: zone.ownerId,
    viewerRole: zone.viewerRole,
  };
}

function decodePostCursor(cursor: string | undefined) {
  const decoded = decodeCursor(cursor ?? null);
  if (!decoded) return null;
  const pinnedFlag = cursorInt(decoded.p, 0, 1);
  const createdAt = cursorIsoDate(decoded.c);
  const id = cursorUuid(decoded.id);
  if (pinnedFlag === null || !createdAt || !id) return null;
  return { pinned: pinnedFlag === 1, createdAt, id };
}

function decodeCommentCursor(cursor: string | undefined) {
  const decoded = decodeCursor(cursor ?? null);
  if (!decoded) return null;
  const createdAt = cursorIsoDate(decoded.c);
  const id = cursorUuid(decoded.id);
  if (!createdAt || !id) return null;
  return { createdAt, id };
}

// ---------------------------------------------------------------------------
// Zone posts and comments
// ---------------------------------------------------------------------------

export interface ZoneDiscussionContext {
  zone: { id: string; name: string; slug: string; archived: boolean };
  allowedKinds: ZonePostKind[];
  canComment: boolean;
}

/** Page-level context for the discussions view; returns null when the viewer gets a 404. */
export async function getZoneDiscussionContext(
  userId: string,
  rawSlug: string,
): Promise<ZoneDiscussionContext | null> {
  let zone: ZoneAccess;
  try {
    zone = await resolveZoneAccess(userId, rawSlug);
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
  const platformRole = await repository.findPlatformRole(userId);
  const role = zone.viewerRole;
  return {
    zone: { id: zone.id, name: zone.name, slug: zone.slug, archived: zone.archived },
    allowedKinds: allowedPostKinds({ role, platformRole, archived: zone.archived }),
    canComment: canCommentOnPost({ role, platformRole, archived: zone.archived }),
  };
}

export async function listZonePosts(
  userId: string,
  rawSlug: string,
  rawQuery: unknown = {},
): Promise<{ items: ZonePostView[]; nextCursor: string | null }> {
  const parsed = postListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const zone = await resolveZoneAccess(userId, rawSlug);
  const cursor = decodePostCursor(parsed.data.cursor);
  const rows = await repository.listZonePosts({
    zoneId: zone.id,
    viewerId: userId,
    cursor,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map((row) => toPostView(row, userId)),
    nextCursor:
      hasMore && last
        ? encodeCursor({ p: last.pinned ? 1 : 0, c: last.createdAt, id: last.id })
        : null,
  };
}

export async function createZonePost(
  userId: string,
  rawSlug: string,
  rawInput: unknown,
): Promise<ZonePostView> {
  const parsed = createPostSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`post:create:${userId}`, RATE_LIMIT_POLICIES.postCreate);
  assertCleanContent({ title: parsed.data.title, body: parsed.data.body });

  const zone = await resolveZoneAccess(userId, rawSlug);
  const platformRole = await repository.findPlatformRole(userId);
  if (
    !canCreatePostKind({
      kind: parsed.data.kind,
      role: zone.viewerRole,
      platformRole,
      archived: zone.archived,
    })
  ) {
    const message = zone.archived
      ? "This Zone is archived and read-only."
      : parsed.data.kind === "announcement"
        ? "Only Zone owners, leaders, moderators or platform admins can post announcements."
        : "Join this Zone to start a post.";
    throw new AppError("FORBIDDEN", message, 403);
  }

  const postId = await withTransaction(async (client) => {
    if (await isUserZoneRestricted(userId, zone.id, client)) {
      throw new AppError(
        "ZONE_RESTRICTED",
        "Your participation in this Zone is temporarily restricted.",
        403,
      );
    }
    const id = await repository.insertPost(client, {
      zoneId: zone.id,
      authorId: userId,
      kind: parsed.data.kind,
      title: parsed.data.title,
      body: parsed.data.body,
    });
    const actorName = await repository.findUserDisplayNameWithClient(client, userId);
    const kindLabel =
      parsed.data.kind === "announcement"
        ? "New announcement"
        : parsed.data.kind === "update"
          ? "New update"
          : "New discussion";
    const notificationTitle = `${kindLabel} in ${zone.name}: ${parsed.data.title}`.slice(0, 160);
    const notificationBody = `${actorName}: ${excerpt(parsed.data.body)}`.slice(0, 2000);
    await notifyZoneMembers(client, {
      zoneId: zone.id,
      excludeUserId: userId,
      type: "post",
      title: notificationTitle,
      body: notificationBody,
      linkPath: `/zones/${zone.slug}/discussions#post-${id}`,
      data: { postId: id, zoneId: zone.id, zoneSlug: zone.slug, kind: parsed.data.kind },
      email: { subject: notificationTitle, template: "zone_post" },
      limit: 200,
    });
    return id;
  });

  const record = await repository.findPostRow(postId, userId);
  if (!record) throw new NotFoundError("Post not found.");
  return toPostView(record, userId);
}

export async function getPostDetail(
  userId: string,
  postId: string,
  rawQuery: unknown = {},
): Promise<PostDetailView> {
  if (!cursorUuid(postId)) throw new NotFoundError("Post not found.");
  const parsed = commentListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const post = await repository.findPostRow(postId, userId);
  if (!post) throw new NotFoundError("Post not found.");
  const cursor = decodeCommentCursor(parsed.data.cursor);
  const rows = await repository.listComments({
    postId,
    viewerId: userId,
    cursor,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  const last = page[page.length - 1];
  return {
    post: toPostView(post, userId),
    comments: page.map((row) => toCommentView(row, userId)),
    commentsNextCursor: hasMore && last ? encodeCursor({ c: last.createdAt, id: last.id }) : null,
  };
}

export async function listComments(
  userId: string,
  postId: string,
  rawQuery: unknown = {},
): Promise<{ items: CommentView[]; nextCursor: string | null }> {
  if (!cursorUuid(postId)) throw new NotFoundError("Post not found.");
  const parsed = commentListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const post = await repository.findPostRow(postId, userId);
  if (!post) throw new NotFoundError("Post not found.");
  const cursor = decodeCommentCursor(parsed.data.cursor);
  const rows = await repository.listComments({
    postId,
    viewerId: userId,
    cursor,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map((row) => toCommentView(row, userId)),
    nextCursor: hasMore && last ? encodeCursor({ c: last.createdAt, id: last.id }) : null,
  };
}

export async function createComment(
  userId: string,
  postId: string,
  rawInput: unknown,
): Promise<CommentView> {
  if (!cursorUuid(postId)) throw new NotFoundError("Post not found.");
  const parsed = createCommentSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`comment:create:${userId}`, RATE_LIMIT_POLICIES.commentCreate);
  assertCleanContent({ body: parsed.data.body });

  const platformRole = await repository.findPlatformRole(userId);
  const comment = await withTransaction(async (client) => {
    const post = await repository.lockPostForComment(client, postId, userId);
    if (!post || post.status !== "published") throw new NotFoundError("Post not found.");
    if (!canViewZoneContent(post.zoneVisibility, Boolean(post.viewerRole))) {
      throw new NotFoundError("Post not found.");
    }
    if (post.authorId !== userId && (await isBlockedEitherWay(client, userId, post.authorId))) {
      throw new NotFoundError("Post not found.");
    }
    if (
      !canCommentOnPost({
        role: post.viewerRole,
        platformRole,
        archived: post.zoneArchived,
      })
    ) {
      throw new AppError(
        "FORBIDDEN",
        post.zoneArchived ? "This Zone is archived and read-only." : "Join this Zone to comment.",
        403,
      );
    }
    if (await isUserZoneRestricted(userId, post.zoneId, client)) {
      throw new AppError(
        "ZONE_RESTRICTED",
        "Your participation in this Zone is temporarily restricted.",
        403,
      );
    }
    const inserted = await repository.insertComment(client, {
      postId,
      authorId: userId,
      body: parsed.data.body,
    });
    if (post.authorId !== userId) {
      const title = "New comment on your post";
      const body =
        `${inserted.authorDisplayName} commented on "${post.title}": ${excerpt(parsed.data.body, 220)}`.slice(
          0,
          2000,
        );
      const linkPath = `/zones/${post.zoneSlug}/discussions#post-${post.id}`;
      await notifyUser(client, {
        userId: post.authorId,
        type: "comment",
        title,
        body,
        linkPath,
        data: {
          postId: post.id,
          commentId: inserted.id,
          zoneId: post.zoneId,
          zoneSlug: post.zoneSlug,
        },
        email: { subject: title, template: "comment" },
      });
    }
    return inserted;
  });

  return toCommentView(comment, userId);
}

export async function removePost(userId: string, postId: string): Promise<{ removed: true }> {
  if (!cursorUuid(postId)) throw new NotFoundError("Post not found.");
  const removed = await repository.removePostRow(userId, postId);
  if (!removed) throw new NotFoundError("Post not found.");
  return { removed: true };
}

export async function removeComment(userId: string, commentId: string): Promise<{ removed: true }> {
  if (!cursorUuid(commentId)) throw new NotFoundError("Comment not found.");
  const removed = await repository.removeCommentRow(userId, commentId);
  if (!removed) throw new NotFoundError("Comment not found.");
  return { removed: true };
}

// ---------------------------------------------------------------------------
// Activity feed
// ---------------------------------------------------------------------------

function toFeedKind(value: string): FeedItemKind {
  switch (value) {
    case "announcement":
      return "announcement";
    case "discussion":
      return "discussion";
    case "update":
      return "update";
    case "activity":
      return "activity";
    case "quest":
      return "quest";
    case "submission":
      return "submission";
    case "achievement":
      return "achievement";
    default:
      return "discussion";
  }
}

export async function listFeed(userId: string, rawQuery: unknown = {}): Promise<FeedListResult> {
  const parsed = feedQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);

  let cursor: repository.FeedCursor | null = null;
  if (parsed.data.cursor) {
    const decoded = decodeCursor(parsed.data.cursor);
    if (decoded) {
      const priority = cursorInt(decoded.p, 0, 9);
      const sortAt = cursorIsoDate(decoded.s);
      const id = cursorUuid(decoded.id);
      if (priority !== null && sortAt && id) cursor = { priority, sortAt, id };
    }
  }

  const rows = await repository.listFeedRows({
    viewerId: userId,
    cursor,
    limit: parsed.data.limit + 1,
  });
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  const last = page[page.length - 1];

  const items: FeedItem[] = page.map((row) => ({
    id: row.id,
    kind: toFeedKind(row.kind),
    title: row.title,
    body: row.body,
    href: row.href,
    createdAt: toIsoRequired(row.sort_at),
    eventAt: toIsoOrNull(row.event_at),
    pinned: row.pinned,
    zone:
      row.zone_id && row.zone_name && row.zone_slug
        ? { id: row.zone_id, name: row.zone_name, slug: row.zone_slug }
        : null,
    actor: row.actor_display_name
      ? {
          username: row.actor_username,
          displayName: row.actor_display_name,
          image: row.actor_image,
        }
      : null,
  }));

  return {
    items,
    nextCursor:
      hasMore && last
        ? encodeCursor({
            p: last.priority,
            s: toIsoRequired(last.sort_at),
            id: last.id,
          })
        : null,
  };
}

export function parseOutboundEmailPayload(raw: unknown) {
  return outboxEmailPayloadSchema.safeParse(raw);
}

// ---------------------------------------------------------------------------
// Notifications and preferences
// ---------------------------------------------------------------------------

function decodeNotificationCursor(cursor: string | undefined) {
  const decoded = decodeCursor(cursor ?? null);
  if (!decoded) return null;
  const createdAt = cursorIsoDate(decoded.c);
  const id = cursorUuid(decoded.id);
  if (!createdAt || !id) return null;
  return { createdAt, id };
}

export async function listNotifications(
  userId: string,
  rawQuery: unknown = {},
): Promise<NotificationListResult> {
  const parsed = notificationListQuerySchema.safeParse(rawQuery ?? {});
  if (!parsed.success) throw invalidInput(parsed.error);
  const filter: NotificationFilter = parsed.data.filter;
  const cursor = decodeNotificationCursor(parsed.data.cursor);
  const [rows, unreadCount] = await Promise.all([
    repository.listNotificationRows({
      userId,
      filter,
      cursor,
      limit: parsed.data.limit + 1,
    }),
    repository.countUnreadNotifications(userId),
  ]);
  const hasMore = rows.length > parsed.data.limit;
  const page = hasMore ? rows.slice(0, parsed.data.limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(toNotificationView),
    unreadCount,
    nextCursor: hasMore && last ? encodeCursor({ c: last.createdAt, id: last.id }) : null,
  };
}

export async function markNotification(
  userId: string,
  notificationId: string,
  rawInput: unknown,
): Promise<NotificationView> {
  if (!cursorUuid(notificationId)) throw new NotFoundError("Notification not found.");
  const parsed = updateNotificationSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const updated = await repository.markNotificationRow(userId, notificationId, parsed.data.read);
  if (!updated) throw new NotFoundError("Notification not found.");
  return toNotificationView(updated);
}

export async function markAllNotificationsRead(userId: string): Promise<{ updated: number }> {
  const updated = await repository.markAllNotificationsRead(userId);
  return { updated };
}

export async function getNotificationPreferences(
  userId: string,
): Promise<NotificationPreferencesView> {
  return repository.getNotificationPreferences(userId);
}

export async function updateNotificationPreferences(
  userId: string,
  rawInput: unknown,
): Promise<NotificationPreferencesView> {
  const parsed = notificationPreferencesSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`notification:toggle:${userId}`, RATE_LIMIT_POLICIES.notificationToggle);
  return repository.upsertNotificationPreferences(userId, parsed.data);
}

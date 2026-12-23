import type { NotificationType, ZonePostKind } from "@/modules/communication/policy";

export interface CommunicationAuthor {
  id: string;
  username: string | null;
  displayName: string;
  image: string | null;
}

export interface ZonePostView {
  id: string;
  zoneId: string;
  zoneSlug: string;
  zoneName: string;
  kind: ZonePostKind;
  pinned: boolean;
  title: string;
  body: string;
  author: CommunicationAuthor;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  viewerCanRemove: boolean;
}

export interface CommentView {
  id: string;
  postId: string;
  body: string;
  author: CommunicationAuthor;
  createdAt: string;
  viewerCanRemove: boolean;
}

export interface PostDetailView {
  post: ZonePostView;
  comments: CommentView[];
  commentsNextCursor: string | null;
}

export type FeedItemKind =
  "announcement" | "discussion" | "update" | "activity" | "quest" | "submission" | "achievement";

export interface FeedItem {
  id: string;
  kind: FeedItemKind;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  eventAt: string | null;
  pinned: boolean;
  zone: { id: string; name: string; slug: string } | null;
  actor: { username: string | null; displayName: string; image: string | null } | null;
}

export interface FeedListResult {
  items: FeedItem[];
  nextCursor: string | null;
}

export interface NotificationView {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath: string | null;
  data: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResult {
  items: NotificationView[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface NotificationPreferencesView {
  inApp: boolean;
  email: boolean;
}

export interface OutboxRunResult {
  processed: number;
  sent: number;
  skipped: number;
  failed: number;
}

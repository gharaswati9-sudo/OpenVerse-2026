"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { MessageCircle, Pin, Send, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { CommunicationReport } from "@/components/communication/CommunicationReport";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { formatUtcDateTime } from "@/lib/time";
import { ZONE_POST_KIND_LABELS, type ZonePostKind } from "@/modules/communication/policy";
import type { CommentView, ZonePostView } from "@/modules/communication/types";

type BadgeTone = "pink" | "sun" | "coral" | "ink" | "lilac" | "brand" | "success" | "danger";

const KIND_TONE: Record<ZonePostKind, BadgeTone> = {
  announcement: "sun",
  discussion: "pink",
  update: "lilac",
};

interface AuthorProps {
  author: { username: string | null; displayName: string; image: string | null };
  size?: "sm" | "default";
}

function Author({ author, size = "sm" }: AuthorProps) {
  return (
    <span className="comm-author">
      <Avatar src={author.image} name={author.displayName} size={size} />
      {author.username ? (
        <Link href={`/u/${author.username}`}>{author.displayName}</Link>
      ) : (
        <span>{author.displayName}</span>
      )}
    </span>
  );
}

interface PostCardProps {
  post: ZonePostView;
  canComment: boolean;
  onRemoved: (postId: string) => void;
}

function PostCard({ post, canComment, onRemoved }: PostCardProps) {
  const commentFieldId = useId();
  const [expanded, setExpanded] = useState(false);
  const [comments, setComments] = useState<CommentView[] | null>(null);
  const [commentsCursor, setCommentsCursor] = useState<string | null>(null);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentCount, setCommentCount] = useState(post.commentCount);
  const [removingCommentId, setRemovingCommentId] = useState<string | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function loadComments(cursor: string | null, append: boolean) {
    setCommentsLoading(true);
    setCommentsError(null);
    const params = new URLSearchParams({ limit: "20" });
    if (cursor) params.set("cursor", cursor);
    const result = await apiRequest<CommentView[]>(
      `/api/v1/posts/${post.id}/comments?${params.toString()}`,
    );
    setCommentsLoading(false);
    if (!result.ok) {
      setCommentsError(result.message);
      return;
    }
    setCommentsCursor(result.nextCursor);
    setComments((current) => {
      if (!append) return result.data;
      const seen = new Set((current ?? []).map((item) => item.id));
      return [...(current ?? []), ...result.data.filter((item) => !seen.has(item.id))];
    });
  }

  function toggleComments() {
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (comments === null) void loadComments(null, false);
  }

  async function submitComment() {
    if (!commentBody.trim()) return;
    setCommentBusy(true);
    setCommentError(null);
    const result = await apiRequest<CommentView>(`/api/v1/posts/${post.id}/comments`, {
      method: "POST",
      body: { body: commentBody },
    });
    setCommentBusy(false);
    if (!result.ok) {
      setCommentError(firstFieldError(result, "body") ?? result.message);
      return;
    }
    setCommentBody("");
    setExpanded(true);
    setComments((current) => [...(current ?? []), result.data]);
    setCommentCount((count) => count + 1);
  }

  async function removeComment(commentId: string) {
    setRemovingCommentId(commentId);
    setActionError(null);
    const result = await apiRequest<{ removed: true }>(`/api/v1/comments/${commentId}`, {
      method: "DELETE",
    });
    setRemovingCommentId(null);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    setComments((current) => (current ?? []).filter((item) => item.id !== commentId));
    setCommentCount((count) => Math.max(0, count - 1));
  }

  async function removePost() {
    if (!window.confirm("Remove this post? It will disappear from the discussions list.")) {
      return;
    }
    setRemoveBusy(true);
    setActionError(null);
    const result = await apiRequest<{ removed: true }>(`/api/v1/posts/${post.id}`, {
      method: "DELETE",
    });
    setRemoveBusy(false);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    onRemoved(post.id);
  }

  return (
    <article className="comm-post card" id={`post-${post.id}`}>
      <div className="comm-post-head">
        <div className="comm-post-badges">
          <Badge tone={KIND_TONE[post.kind]}>{ZONE_POST_KIND_LABELS[post.kind]}</Badge>
          {post.pinned ? (
            <Badge tone="ink">
              <Pin size={13} aria-hidden="true" />
              Pinned
            </Badge>
          ) : null}
        </div>
        <time dateTime={post.createdAt} className="comm-time">
          {formatUtcDateTime(post.createdAt)}
        </time>
      </div>

      <h2 className="comm-post-title">{post.title}</h2>
      <div className="comm-post-author">
        <Author author={post.author} />
      </div>
      <p className="comm-post-body">{post.body}</p>

      {actionError ? (
        <p className="field-error" role="alert">
          {actionError}
        </p>
      ) : null}

      <div className="comm-post-actions">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={toggleComments}
          aria-expanded={expanded}
          aria-controls={`${commentFieldId}-list`}
        >
          <MessageCircle size={15} aria-hidden="true" />
          {commentCount} {commentCount === 1 ? "comment" : "comments"}
        </Button>
        {post.viewerCanRemove ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void removePost()}
            disabled={removeBusy}
          >
            <Trash2 size={15} aria-hidden="true" />
            {removeBusy ? "Removing…" : "Remove"}
          </Button>
        ) : null}
        <CommunicationReport targetType="post" targetId={post.id} compact />
      </div>

      {expanded ? (
        <section className="comm-comments" id={`${commentFieldId}-list`} aria-label="Comments">
          {commentsLoading ? <LoadingState compact label="Loading comments…" /> : null}
          {commentsError ? (
            <ErrorState
              title="Could not load comments"
              description={commentsError}
              onRetry={() => void loadComments(commentsCursor, comments !== null)}
            />
          ) : null}
          {!commentsLoading && !commentsError && comments !== null && comments.length === 0 ? (
            <p className="field-hint">No comments yet. Start the conversation.</p>
          ) : null}
          {comments && comments.length > 0 ? (
            <div className="comm-comment-list">
              {comments.map((comment) => (
                <div key={comment.id} className="comm-comment">
                  <div className="comm-comment-head">
                    <Author author={comment.author} />
                    <time dateTime={comment.createdAt} className="comm-time">
                      {formatUtcDateTime(comment.createdAt)}
                    </time>
                  </div>
                  <p className="comm-comment-body">{comment.body}</p>
                  <div className="comm-comment-actions">
                    {comment.viewerCanRemove ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void removeComment(comment.id)}
                        disabled={removingCommentId === comment.id}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        {removingCommentId === comment.id ? "Removing…" : "Remove"}
                      </Button>
                    ) : null}
                    <CommunicationReport targetType="comment" targetId={comment.id} compact />
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {commentsCursor && !commentsLoading ? (
            <div className="row">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void loadComments(commentsCursor, true)}
                disabled={commentsLoading}
              >
                Load more comments
              </Button>
            </div>
          ) : null}

          {canComment ? (
            <form
              className="comm-comment-form"
              onSubmit={(event) => {
                event.preventDefault();
                void submitComment();
              }}
            >
              <div className="field">
                <Label htmlFor={`${commentFieldId}-body`}>Add a comment</Label>
                <Textarea
                  id={`${commentFieldId}-body`}
                  rows={2}
                  maxLength={2000}
                  value={commentBody}
                  onChange={(event) => {
                    setCommentBody(event.target.value);
                    setCommentError(null);
                  }}
                  placeholder="Keep it kind and on topic."
                  disabled={commentBusy || commentsLoading}
                />
              </div>
              {commentError ? (
                <p className="field-error" role="alert">
                  {commentError}
                </p>
              ) : null}
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={commentBusy || commentsLoading || !commentBody.trim()}
              >
                <Send size={15} aria-hidden="true" />
                {commentBusy ? "Posting…" : "Post comment"}
              </Button>
            </form>
          ) : (
            <p className="field-hint">Comments are read-only for you in this Zone.</p>
          )}
        </section>
      ) : null}
    </article>
  );
}

interface ZoneDiscussionsProps {
  zone: { slug: string; name: string };
  initialPosts: ZonePostView[];
  initialCursor: string | null;
  allowedKinds: ZonePostKind[];
  canComment: boolean;
  archived: boolean;
}

export function ZoneDiscussions({
  zone,
  initialPosts,
  initialCursor,
  allowedKinds,
  canComment,
  archived,
}: ZoneDiscussionsProps) {
  const formId = useId();
  const defaultKind: ZonePostKind = allowedKinds.includes("discussion")
    ? "discussion"
    : (allowedKinds[0] ?? "discussion");
  const [posts, setPosts] = useState<ZonePostView[]>(initialPosts);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [kind, setKind] = useState<ZonePostKind>(defaultKind);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    setListError(null);
    const params = new URLSearchParams({ cursor, limit: "20" });
    const result = await apiRequest<ZonePostView[]>(
      `/api/v1/zones/${zone.slug}/posts?${params.toString()}`,
    );
    setLoadingMore(false);
    if (!result.ok) {
      setListError(result.message);
      return;
    }
    setCursor(result.nextCursor);
    setPosts((current) => {
      const seen = new Set(current.map((item) => item.id));
      return [...current, ...result.data.filter((item) => !seen.has(item.id))];
    });
  }

  async function submitPost() {
    setPosting(true);
    setFormError(null);
    setNotice(null);
    const result = await apiRequest<ZonePostView>(`/api/v1/zones/${zone.slug}/posts`, {
      method: "POST",
      body: { kind, title, body },
    });
    setPosting(false);
    if (!result.ok) {
      setFormError(
        firstFieldError(result, "title") ??
          firstFieldError(result, "body") ??
          firstFieldError(result, "kind") ??
          result.message,
      );
      return;
    }
    setPosts((current) => [result.data, ...current]);
    setTitle("");
    setBody("");
    setNotice(
      `${ZONE_POST_KIND_LABELS[result.data.kind]} published in ${zone.name}. Zone members have been notified.`,
    );
  }

  const canPost = allowedKinds.length > 0;

  return (
    <div className="comm-discussions">
      {canPost ? (
        <Card className="comm-post-form-card">
          <form
            className="comm-post-form"
            aria-label="Create a post"
            onSubmit={(event) => {
              event.preventDefault();
              void submitPost();
            }}
          >
            <div className="comm-post-form-head">
              <h2>Start a post</h2>
              <p className="field-hint">
                Announcements are for owners, leaders, moderators and admins. Everyone in the Zone
                can start discussions and share updates.
              </p>
            </div>
            <div className="comm-post-form-row">
              <div className="field">
                <Label htmlFor={`${formId}-kind`}>Post type</Label>
                <Select
                  id={`${formId}-kind`}
                  value={kind}
                  onChange={(event) => setKind(event.target.value as ZonePostKind)}
                  disabled={posting}
                >
                  {allowedKinds.map((item) => (
                    <option key={item} value={item}>
                      {ZONE_POST_KIND_LABELS[item]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="field comm-post-title-field">
                <Label htmlFor={`${formId}-title`}>Title</Label>
                <Input
                  id={`${formId}-title`}
                  value={title}
                  maxLength={120}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setFormError(null);
                  }}
                  placeholder="What should members know?"
                  disabled={posting}
                  required
                />
              </div>
            </div>
            <div className="field">
              <Label htmlFor={`${formId}-body`}>Message</Label>
              <Textarea
                id={`${formId}-body`}
                rows={4}
                maxLength={5000}
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                  setFormError(null);
                }}
                placeholder="Share details, ask a question, or post an update."
                disabled={posting}
                required
              />
            </div>
            {formError ? (
              <p className="field-error" role="alert">
                {formError}
              </p>
            ) : null}
            {notice ? (
              <p className="field-success" role="status">
                {notice}
              </p>
            ) : null}
            <div className="row">
              <Button
                type="submit"
                variant="primary"
                disabled={posting || !title.trim() || !body.trim()}
              >
                <Send size={15} aria-hidden="true" />
                {posting ? "Publishing…" : "Publish post"}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <div className="state-box state-denied" role="status">
          <h3>{archived ? "This Zone is archived" : "Join to post"}</h3>
          <p>
            {archived
              ? "Archived Zones are read-only. You can still read discussions and comments."
              : "Discussions and updates are for Zone members. Join this Zone from its main page to participate."}
          </p>
        </div>
      )}

      {loadingMore ? <LoadingState compact label="Loading discussions…" /> : null}

      {posts.length === 0 && !loadingMore ? (
        <EmptyState
          title="No discussions yet"
          description={
            canPost
              ? "Be the first to start a conversation, ask a question or share a Zone update."
              : "When members start a discussion or post an update, it will appear here."
          }
          mascot={false}
        />
      ) : (
        <div className="comm-post-list">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              canComment={canComment}
              onRemoved={(postId) =>
                setPosts((current) => current.filter((item) => item.id !== postId))
              }
            />
          ))}
        </div>
      )}

      {listError ? (
        <ErrorState
          title="Could not load more posts"
          description={listError}
          onRetry={() => void loadMore()}
        />
      ) : null}

      {cursor && !loadingMore ? (
        <div className="row comm-load-more">
          <Button type="button" variant="ghost" size="sm" onClick={() => void loadMore()}>
            Load more posts
          </Button>
        </div>
      ) : null}
    </div>
  );
}

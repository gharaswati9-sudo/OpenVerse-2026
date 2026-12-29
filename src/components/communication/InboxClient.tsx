"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Mail, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { formatUtcDateTime } from "@/lib/time";
import type { NotificationFilter, NotificationType } from "@/modules/communication/policy";
import type {
  NotificationListResult,
  NotificationPreferencesView,
  NotificationView,
} from "@/modules/communication/types";

type BadgeTone = "pink" | "sun" | "coral" | "ink" | "lilac" | "brand" | "success" | "danger";

const TYPE_META: Record<NotificationType, { label: string; tone: BadgeTone }> = {
  invite: { label: "Join request", tone: "lilac" },
  rsvp: { label: "Activity", tone: "brand" },
  quest_deadline: { label: "Deadline", tone: "coral" },
  team: { label: "Team", tone: "pink" },
  review: { label: "Review", tone: "sun" },
  result: { label: "Result", tone: "success" },
  game_event: { label: "Game", tone: "pink" },
  moderation: { label: "Moderation", tone: "danger" },
  system: { label: "System", tone: "ink" },
  post: { label: "Zone post", tone: "sun" },
  comment: { label: "Comment", tone: "brand" },
  appeal: { label: "Appeal", tone: "ink" },
};

interface InboxClientProps {
  initialNotifications: NotificationView[];
  initialNextCursor: string | null;
  initialUnreadCount: number;
  initialPreferences: NotificationPreferencesView;
}

export function InboxClient({
  initialNotifications,
  initialNextCursor,
  initialUnreadCount,
  initialPreferences,
}: InboxClientProps) {
  const prefsId = useId();
  const listRequestId = useRef(0);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [items, setItems] = useState<NotificationView[]>(initialNotifications);
  const [cursor, setCursor] = useState<string | null>(initialNextCursor);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savedPrefs, setSavedPrefs] = useState(initialPreferences);
  const [inApp, setInApp] = useState(initialPreferences.inApp);
  const [email, setEmail] = useState(initialPreferences.email);
  const [prefsBusy, setPrefsBusy] = useState(false);
  const [prefsMessage, setPrefsMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchList(
    nextFilter: NotificationFilter,
    nextCursor: string | null,
    append: boolean,
  ) {
    const requestId = ++listRequestId.current;
    setLoadingList(true);
    setListError(null);
    const params = new URLSearchParams({ filter: nextFilter, limit: "20" });
    if (nextCursor) params.set("cursor", nextCursor);
    const result = await apiRequest<NotificationListResult>(
      `/api/v1/notifications?${params.toString()}`,
    );
    if (requestId !== listRequestId.current) return;
    setLoadingList(false);
    if (!result.ok) {
      setListError(result.message);
      return;
    }
    setUnreadCount(result.data.unreadCount);
    setCursor(result.nextCursor);
    setItems((current) => {
      if (!append) return result.data.items;
      const seen = new Set(current.map((item) => item.id));
      return [...current, ...result.data.items.filter((item) => !seen.has(item.id))];
    });
  }

  function changeFilter(nextFilter: NotificationFilter) {
    if (nextFilter === filter) return;
    setFilter(nextFilter);
    void fetchList(nextFilter, null, false);
  }

  async function toggleRead(item: NotificationView) {
    setBusyId(item.id);
    setActionError(null);
    const result = await apiRequest<NotificationView>(`/api/v1/notifications/${item.id}`, {
      method: "PATCH",
      body: { read: !item.readAt },
    });
    setBusyId(null);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    const wasUnread = !item.readAt;
    const nowUnread = !result.data.readAt;
    setItems((current) => current.map((entry) => (entry.id === item.id ? result.data : entry)));
    if (wasUnread !== nowUnread)
      setUnreadCount((count) => Math.max(0, count + (nowUnread ? 1 : -1)));
  }

  async function markAllRead() {
    setMarkingAll(true);
    setActionError(null);
    const result = await apiRequest<{ updated: number }>("/api/v1/notifications/read-all", {
      method: "POST",
    });
    setMarkingAll(false);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    const now = new Date().toISOString();
    setItems((current) =>
      current.map((entry) => (entry.readAt ? entry : { ...entry, readAt: now })),
    );
    setUnreadCount(0);
  }

  async function savePreferences() {
    setPrefsBusy(true);
    setPrefsMessage(null);
    const result = await apiRequest<NotificationPreferencesView>(
      "/api/v1/notification-preferences",
      { method: "PUT", body: { inApp, email } },
    );
    setPrefsBusy(false);
    if (!result.ok) {
      setPrefsMessage({
        tone: "error",
        text: firstFieldError(result, "inApp") ?? result.message,
      });
      return;
    }
    setSavedPrefs(result.data);
    setInApp(result.data.inApp);
    setEmail(result.data.email);
    setPrefsMessage({ tone: "success", text: "Notification preferences saved." });
  }

  const savingPrefsDirty = inApp !== savedPrefs.inApp || email !== savedPrefs.email;

  return (
    <div className="comm-inbox">
      <div className="comm-inbox-main">
        <Card>
          <CardHeader className="comm-inbox-head">
            <div>
              <CardTitle>
                <Bell size={18} aria-hidden="true" /> Notifications
              </CardTitle>
              <CardDescription>
                Zone posts, comments, events, quests and moderation updates all land here.
              </CardDescription>
            </div>
            <div className="comm-inbox-tools">
              <Badge tone={unreadCount > 0 ? "sun" : "lilac"}>{unreadCount} unread</Badge>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void markAllRead()}
                disabled={markingAll || unreadCount === 0}
              >
                <CheckCheck size={15} aria-hidden="true" />
                {markingAll ? "Marking…" : "Mark all read"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="comm-inbox-content">
            <div className="comm-inbox-filter-row">
              <div className="segmented" role="group" aria-label="Filter notifications">
                <button
                  type="button"
                  aria-pressed={filter === "all"}
                  onClick={() => changeFilter("all")}
                >
                  All
                </button>
                <button
                  type="button"
                  aria-pressed={filter === "unread"}
                  onClick={() => changeFilter("unread")}
                >
                  Unread
                </button>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void fetchList(filter, null, false)}
                disabled={loadingList}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Refresh
              </Button>
            </div>

            {actionError ? (
              <p className="field-error" role="alert">
                {actionError}
              </p>
            ) : null}

            {loadingList ? <LoadingState compact label="Loading notifications…" /> : null}

            {!loadingList && listError && items.length === 0 ? (
              <ErrorState
                title="Could not load notifications"
                description={listError}
                onRetry={() => void fetchList(filter, null, false)}
              />
            ) : null}

            {!loadingList && !listError && items.length === 0 ? (
              <EmptyState
                title={filter === "unread" ? "No unread notifications" : "You are all caught up"}
                description={
                  filter === "unread"
                    ? "Nothing needs your attention right now. Switch to All to see older updates."
                    : "When you join Zones, RSVP to activities or get moderation updates, they show up here."
                }
                action={{ href: "/home", label: "Back to feed" }}
                mascot={false}
              />
            ) : null}

            {items.length > 0 ? (
              <ul className="comm-notification-list">
                {items.map((item) => {
                  const meta = TYPE_META[item.type];
                  return (
                    <li
                      key={item.id}
                      className={
                        item.readAt
                          ? "comm-notification"
                          : "comm-notification comm-notification-unread"
                      }
                    >
                      <div className="comm-notification-main">
                        <div className="comm-notification-head">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <time dateTime={item.createdAt}>{formatUtcDateTime(item.createdAt)}</time>
                        </div>
                        {item.linkPath ? (
                          <Link href={item.linkPath} className="comm-notification-title">
                            {item.title}
                          </Link>
                        ) : (
                          <strong className="comm-notification-title">{item.title}</strong>
                        )}
                        <p className="comm-notification-body">{item.body}</p>
                      </div>
                      <div className="comm-notification-actions">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void toggleRead(item)}
                          disabled={busyId === item.id}
                        >
                          {busyId === item.id
                            ? "Saving…"
                            : item.readAt
                              ? "Mark unread"
                              : "Mark read"}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {!loadingList && listError && items.length > 0 ? (
              <ErrorState
                title="Could not update notifications"
                description={listError}
                onRetry={() => void fetchList(filter, null, false)}
              />
            ) : null}

            {!loadingList && cursor ? (
              <div className="row comm-load-more">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void fetchList(filter, cursor, true)}
                >
                  Load more
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <aside className="comm-inbox-aside">
        <Card>
          <CardHeader>
            <CardTitle>
              <Mail size={18} aria-hidden="true" /> Notification preferences
            </CardTitle>
            <CardDescription>
              Choose how Zonbify reaches you. Transactional messages only — never marketing.
            </CardDescription>
          </CardHeader>
          <CardContent className="comm-prefs">
            <label className="comm-toggle" htmlFor={`${prefsId}-in-app`}>
              <input
                id={`${prefsId}-in-app`}
                type="checkbox"
                checked={inApp}
                onChange={(event) => {
                  setInApp(event.target.checked);
                  setPrefsMessage(null);
                }}
                disabled={prefsBusy}
              />
              <span>
                <strong>In-app notifications</strong>
                <small>Keep a record of updates in your inbox.</small>
              </span>
            </label>
            <label className="comm-toggle" htmlFor={`${prefsId}-email`}>
              <input
                id={`${prefsId}-email`}
                type="checkbox"
                checked={email}
                onChange={(event) => {
                  setEmail(event.target.checked);
                  setPrefsMessage(null);
                }}
                disabled={prefsBusy}
              />
              <span>
                <strong>Email notifications</strong>
                <small>Occasional transactional email when something needs you.</small>
              </span>
            </label>
            {prefsMessage ? (
              <p
                className={prefsMessage.tone === "success" ? "field-success" : "field-error"}
                role={prefsMessage.tone === "success" ? "status" : "alert"}
              >
                {prefsMessage.text}
              </p>
            ) : null}
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void savePreferences()}
              disabled={prefsBusy || !savingPrefsDirty}
            >
              {prefsBusy ? "Saving…" : "Save preferences"}
            </Button>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

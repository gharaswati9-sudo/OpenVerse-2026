"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Award,
  CalendarDays,
  ClipboardCheck,
  Megaphone,
  MessageCircle,
  Newspaper,
  PencilLine,
  Target,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { apiRequest } from "@/lib/client-api";
import { formatUtcDate, formatUtcDateTime } from "@/lib/time";
import type { FeedItem } from "@/modules/communication/types";

type BadgeTone = "pink" | "sun" | "coral" | "ink" | "lilac" | "brand" | "success" | "danger";

const KIND_META: Record<FeedItem["kind"], { label: string; tone: BadgeTone }> = {
  announcement: { label: "Announcement", tone: "sun" },
  discussion: { label: "Discussion", tone: "pink" },
  update: { label: "Update", tone: "lilac" },
  activity: { label: "Activity", tone: "brand" },
  quest: { label: "Quest", tone: "coral" },
  submission: { label: "Submission", tone: "success" },
  achievement: { label: "Achievement", tone: "ink" },
};

function FeedKindIcon({ kind }: { kind: FeedItem["kind"] }) {
  switch (kind) {
    case "announcement":
      return <Megaphone size={16} aria-hidden="true" />;
    case "activity":
      return <CalendarDays size={16} aria-hidden="true" />;
    case "quest":
      return <Target size={16} aria-hidden="true" />;
    case "submission":
      return <ClipboardCheck size={16} aria-hidden="true" />;
    case "achievement":
      return <Award size={16} aria-hidden="true" />;
    case "update":
      return <PencilLine size={16} aria-hidden="true" />;
    case "discussion":
    default:
      return <MessageCircle size={16} aria-hidden="true" />;
  }
}

function feedKey(item: FeedItem): string {
  return `${item.kind}:${item.id}`;
}

function FeedCard({ item }: { item: FeedItem }) {
  const meta = KIND_META[item.kind];
  const eventLabel =
    item.kind === "activity" ? "Starts" : item.kind === "quest" ? "Submission deadline" : null;
  return (
    <article className={`comm-feed-item comm-feed-${item.kind}`}>
      <div className="comm-feed-item-head">
        <div className="comm-feed-kind">
          <Badge tone={meta.tone}>
            <FeedKindIcon kind={item.kind} />
            {meta.label}
          </Badge>
          {item.pinned ? <Badge tone="ink">Pinned</Badge> : null}
        </div>
        <time dateTime={item.createdAt} className="comm-feed-date">
          {formatUtcDate(item.createdAt)}
        </time>
      </div>

      <h3 className="comm-feed-title">
        <Link href={item.href}>{item.title}</Link>
      </h3>
      {item.body ? <p className="comm-feed-body">{item.body}</p> : null}

      {item.eventAt && eventLabel ? (
        <p className="comm-feed-event">
          <CalendarDays size={14} aria-hidden="true" />
          {eventLabel}: <strong>{formatUtcDateTime(item.eventAt)}</strong>
        </p>
      ) : null}

      <div className="comm-feed-meta">
        {item.zone ? (
          <Link href={`/zones/${item.zone.slug}`} className="comm-feed-zone">
            <Users size={14} aria-hidden="true" />
            {item.zone.name}
          </Link>
        ) : null}
        {item.actor ? (
          <span className="comm-feed-actor">
            <Avatar src={item.actor.image} name={item.actor.displayName} size="sm" />
            {item.actor.username ? (
              <Link href={`/u/${item.actor.username}`}>{item.actor.displayName}</Link>
            ) : (
              <span>{item.actor.displayName}</span>
            )}
          </span>
        ) : null}
      </div>
    </article>
  );
}

interface FeedListProps {
  initialItems: FeedItem[];
  initialCursor: string | null;
}

export function FeedList({ initialItems, initialCursor }: FeedListProps) {
  const [items, setItems] = useState<FeedItem[]>(initialItems);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    if (!cursor) return;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ cursor, limit: "20" });
    const result = await apiRequest<FeedItem[]>(`/api/v1/feed?${params.toString()}`);
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setItems((current) => {
      const seen = new Set(current.map(feedKey));
      const next = result.data.filter((item) => !seen.has(feedKey(item)));
      return [...current, ...next];
    });
    setCursor(result.nextCursor);
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="Your feed is quiet"
        description="Join a Zone or follow public Zones to see announcements, activities, quests and milestones here."
        action={{ href: "/zones", label: "Explore Zones" }}
      />
    );
  }

  return (
    <div className="comm-feed-wrap">
      {loading ? <LoadingState compact label="Loading more from your feed…" /> : null}
      <div className="comm-feed">
        {items.map((item) => (
          <FeedCard key={feedKey(item)} item={item} />
        ))}
      </div>
      {error ? (
        <ErrorState
          title="Could not load more"
          description={error}
          onRetry={() => void loadMore()}
        />
      ) : null}
      {cursor ? (
        <div className="row comm-load-more">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void loadMore()}
            disabled={loading}
          >
            <Newspaper size={15} aria-hidden="true" />
            {loading ? "Loading…" : "Load more"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

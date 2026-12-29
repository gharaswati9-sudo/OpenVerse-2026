import Link from "next/link";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  ACTIVITY_FORMAT_LABELS,
  accessibilityLabel,
  type ActivityFormat,
} from "@/modules/activities/policy";
import type { ActivitySummary } from "@/modules/activities/types";

export function formatActivityTime(startAt: string, endAt: string, timeZone: string): string {
  try {
    const dateFormatter = new Intl.DateTimeFormat("en", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone,
    });
    const timeFormatter = new Intl.DateTimeFormat("en", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    });
    const sameDay =
      new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(startAt)) ===
      new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(endAt));
    const dateLabel = dateFormatter.format(new Date(startAt));
    return sameDay
      ? `${dateLabel} · ${timeFormatter.format(new Date(startAt))} – ${timeFormatter.format(new Date(endAt))}`
      : `${dateLabel} ${timeFormatter.format(new Date(startAt))} → ${dateFormatter.format(new Date(endAt))} ${timeFormatter.format(new Date(endAt))}`;
  } catch {
    return new Date(startAt).toLocaleString();
  }
}

export function formatShortTimeZone(format: ActivityFormat): string {
  return ACTIVITY_FORMAT_LABELS[format];
}

export function capacityLabel(
  activity: Pick<ActivitySummary, "capacity" | "goingCount" | "capacityState" | "remainingSeats">,
): string {
  if (activity.capacityState === "unlimited") return `${activity.goingCount} going`;
  if (activity.capacityState === "full")
    return `Full · ${activity.goingCount}/${activity.capacity}`;
  return `${activity.goingCount}/${activity.capacity} going · ${activity.remainingSeats} left`;
}

interface ActivityCardProps {
  activity: ActivitySummary;
}

export function ActivityCard({ activity }: ActivityCardProps) {
  const where =
    activity.format === "online"
      ? "Online"
      : activity.areaLabel
        ? activity.areaLabel
        : "Area not shared";

  return (
    <article className="activity-card">
      <div className="zone-tags">
        <Badge tone="pink">{ACTIVITY_FORMAT_LABELS[activity.format]}</Badge>
        <Badge tone="lilac">{activity.category}</Badge>
        {activity.status === "cancelled" ? <Badge tone="danger">Cancelled</Badge> : null}
        {activity.status === "published" && activity.viewerRsvp === "going" ? <Badge tone="success">Going</Badge> : null}
        {activity.isOrganizer ? <Badge tone="brand">You organize</Badge> : null}
        {activity.distanceBand ? <Badge tone="sun">{activity.distanceBand.label}</Badge> : null}
      </div>
      <h3>
        <Link href={`/activities/${activity.id}`}>{activity.title}</Link>
      </h3>
      <div className="activity-meta">
        <span className="inline-flex items-center gap-1">
          <CalendarDays size={14} aria-hidden="true" />
          {formatActivityTime(activity.startAt, activity.endAt, activity.timezone)}
        </span>
        <span className="inline-flex items-center gap-1">
          <MapPin size={14} aria-hidden="true" />
          {where}
        </span>
        <span className="inline-flex items-center gap-1">
          <Users size={14} aria-hidden="true" />
          {capacityLabel(activity)}
        </span>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        Hosted by <strong>{activity.hostLabel ?? activity.hostName}</strong> ·{" "}
        <Link href={`/zones/${activity.zoneSlug}`} className="text-link">
          {activity.zoneName}
        </Link>
      </p>
      {activity.accessibility.length > 0 ? (
        <ul className="chip-list">
          {activity.accessibility.slice(0, 4).map((key) => (
            <li key={key} className="chip chip-soft">
              {accessibilityLabel(key)}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

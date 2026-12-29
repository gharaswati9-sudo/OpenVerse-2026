import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, ExternalLink, MapPin, ShieldCheck, Users } from "lucide-react";
import { ActivityActions } from "@/components/activities/ActivityActions";
import { capacityLabel, formatActivityTime } from "@/components/activities/ActivityCard";
import { SafetyNotice } from "@/components/safety/SafetyNotice";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireOnboardedSession } from "@/lib/session";
import {
  ACTIVITY_FORMAT_LABELS,
  accessibilityLabel,
  VENUE_VISIBILITY_LABELS,
  type VenueVisibility,
} from "@/modules/activities/policy";
import * as activitiesService from "@/modules/activities/service";

interface ActivityPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: ActivityPageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Activity ${decodeURIComponent(id)}` };
}

export default async function ActivityPage({ params }: ActivityPageProps) {
  const { id } = await params;
  const session = await requireOnboardedSession();
  const activity = await activitiesService.getActivityById(session.userId, id);
  if (!activity) notFound();

  const where =
    activity.format === "online"
      ? "Online"
      : activity.areaLabel
        ? `Approximate area: ${activity.areaLabel}`
        : "Area not shared";

  return (
    <div className="community-layout">
      <div className="community-head">
        <div>
          <Link href="/activities" className="text-link">
            ← All activities
          </Link>
          <h1>{activity.title}</h1>
          <div className="zone-tags" style={{ marginTop: 8 }}>
            <Badge tone="pink">{ACTIVITY_FORMAT_LABELS[activity.format]}</Badge>
            <Badge tone="lilac">{activity.category}</Badge>
            {activity.status === "cancelled" ? <Badge tone="danger">Cancelled</Badge> : null}
            {activity.isOrganizer ? <Badge tone="brand">You organize</Badge> : null}
            {activity.status === "published" && activity.viewerRsvp === "going" ? (
              <Badge tone="success">Going</Badge>
            ) : null}
          </div>
        </div>
      </div>

      {activity.status === "cancelled" ? (
        <div className="state-box state-denied" role="status">
          <h3>This activity was cancelled</h3>
          <p>
            {activity.cancelReason
              ? `Reason: ${activity.cancelReason}`
              : "The organizer cancelled this activity."}
          </p>
        </div>
      ) : null}

      <div className="detail-grid">
        <div className="stack" style={{ gap: 22 }}>
          <Card>
            <div className="detail-section">
              <h2>Details</h2>
              <div className="activity-meta">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays size={15} aria-hidden="true" />
                  {formatActivityTime(activity.startAt, activity.endAt, activity.timezone)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={15} aria-hidden="true" />
                  {activity.timezone}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin size={15} aria-hidden="true" />
                  {where}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users size={15} aria-hidden="true" />
                  {capacityLabel(activity)}
                </span>
              </div>
              <p style={{ whiteSpace: "pre-line", margin: 0 }}>{activity.description}</p>
              {activity.eligibility ? (
                <p style={{ margin: 0 }}>
                  <strong>Eligibility:</strong> {activity.eligibility}
                </p>
              ) : null}
              {activity.accessibility.length > 0 ? (
                <ul className="chip-list">
                  {activity.accessibility.map((key) => (
                    <li key={key} className="chip chip-soft">
                      {accessibilityLabel(key)}
                    </li>
                  ))}
                </ul>
              ) : null}
              <p style={{ margin: 0 }}>
                Hosted by <strong>{activity.hostLabel ?? activity.hostName}</strong>
                {activity.hostUsername ? (
                  <>
                    {" "}
                    (
                    <Link href={`/u/${activity.hostUsername}`} className="text-link">
                      @{activity.hostUsername}
                    </Link>
                    )
                  </>
                ) : null}{" "}
                in{" "}
                <Link href={`/zones/${activity.zoneSlug}`} className="text-link">
                  {activity.zoneName}
                </Link>
              </p>
            </div>
          </Card>

          <Card>
            <div className="detail-section">
              <h2>Venue & access</h2>
              <p className="field-hint" style={{ margin: 0 }}>
                {activity.venueHint}
              </p>
              {activity.venueRevealed && activity.exactVenue ? (
                <div className="invite-box">
                  <strong>Exact venue</strong>
                  {activity.exactVenue.name ? <span>{activity.exactVenue.name}</span> : null}
                  {activity.exactVenue.address ? (
                    <span style={{ whiteSpace: "pre-line" }}>{activity.exactVenue.address}</span>
                  ) : null}
                  {activity.exactVenue.notes ? (
                    <span style={{ whiteSpace: "pre-line" }}>{activity.exactVenue.notes}</span>
                  ) : null}
                </div>
              ) : null}
              {activity.onlineJoinUrl ? (
                <p style={{ margin: 0 }}>
                  <a
                    href={activity.onlineJoinUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-link inline-flex items-center gap-1"
                  >
                    Open online join link
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </p>
              ) : null}
              <p className="field-hint" style={{ margin: 0 }}>
                Venue visibility:{" "}
                {VENUE_VISIBILITY_LABELS[activity.venueVisibility as VenueVisibility]}
              </p>
            </div>
          </Card>

          <Card>
            <div className="detail-section">
              <h2>Safety notes</h2>
              {activity.format !== "online" ? <SafetyNotice /> : null}
              <p style={{ whiteSpace: "pre-line", margin: 0 }}>{activity.safetyNotes}</p>
              {activity.format !== "online" ? (
                <p className="field-hint" style={{ margin: 0 }}>
                  Meet in a public place, tell someone where you are going and leave if you feel
                  unsafe.
                </p>
              ) : null}
              <p className="field-hint" style={{ margin: 0 }}>
                <ShieldCheck size={14} aria-hidden="true" /> {activity.cancellationPolicy}
              </p>
            </div>
          </Card>

          {activity.participants && !activity.isOrganizer ? (
            <Card>
              <div className="detail-section">
                <h2>Who is going ({activity.participantCount})</h2>
                <ul className="person-list">
                  {activity.participants.map((participant) => (
                    <li key={participant.userId} className="person-row">
                      <Avatar src={participant.image} name={participant.displayName} size="sm" />
                      <div className="person-row-text">
                        <Link href={`/u/${participant.username}`}>{participant.displayName}</Link>
                        <small>@{participant.username}</small>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          ) : null}
        </div>

        <aside className="stack" style={{ gap: 18 }}>
          <Card>
            <div className="detail-section">
              <h2>Your spot</h2>
              <ActivityActions activity={activity} />
            </div>
          </Card>

          <Card>
            <div className="detail-section">
              <h2>Zone rules</h2>
              {activity.zoneRules.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  No rules listed.
                </p>
              ) : (
                <ol className="rule-list">
                  {activity.zoneRules.map((rule) => (
                    <li key={rule.id} className="rule-item">
                      <strong>{rule.title}</strong>
                      <span>{rule.body}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, MessageCircle, Plus, Users } from "lucide-react";
import { ActivityCard } from "@/components/activities/ActivityCard";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ZoneActions } from "@/components/zones/ZoneActions";
import { ZoneJoinRequests } from "@/components/zones/ZoneJoinRequests";
import { cn } from "@/lib/utils";
import { canManageQuestRole } from "@/modules/quests/policy";
import { requireOnboardedSession } from "@/lib/session";
import * as activitiesService from "@/modules/activities/service";
import {
  ZONE_JOIN_POLICY_LABELS,
  ZONE_ROLE_LABELS,
  ZONE_SCOPE_LABELS,
  ZONE_VISIBILITY_LABELS,
} from "@/modules/zones/policy";
import * as zonesService from "@/modules/zones/service";

interface ZonePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ZonePageProps): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Zone ${decodeURIComponent(slug)}` };
}

export default async function ZonePage({ params }: ZonePageProps) {
  const { slug } = await params;
  const session = await requireOnboardedSession();
  const zone = await zonesService.getZoneBySlug(session.userId, slug);
  if (!zone) notFound();
  const viewerCanCreateQuest = zone.viewerRole ? canManageQuestRole(zone.viewerRole) : false;

  const activities = await activitiesService
    .listActivities(session.userId, { view: "zone", zoneId: zone.id, limit: 6 })
    .catch(() => ({ items: [], nextCursor: null }));
  const locationLabel = zone.isOnline ? "Online / global" : (zone.areaLabel ?? "Area not shared");

  return (
    <div className="community-layout">
      <div className="community-head">
        <div>
          <Link href="/zones" className="text-link">
            ← All Zones
          </Link>
          <h1>{zone.name}</h1>
          <p className="lead">{zone.purpose}</p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <div className="zone-tags">
            <Badge tone="pink">{zone.category}</Badge>
            <Badge tone="lilac">{ZONE_VISIBILITY_LABELS[zone.visibility]}</Badge>
            <Badge tone="sun">{ZONE_JOIN_POLICY_LABELS[zone.joinPolicy]}</Badge>
            <Badge tone="ink">{ZONE_SCOPE_LABELS[zone.scope]}</Badge>
            {zone.viewerRole ? (
              <Badge tone="brand">{ZONE_ROLE_LABELS[zone.viewerRole]}</Badge>
            ) : null}
            {zone.archived ? <Badge tone="danger">Archived</Badge> : null}
          </div>
          <Link
            href={`/zones/${zone.slug}/discussions`}
            className={cn(buttonVariants({ variant: "default", size: "sm" }))}
          >
            <MessageCircle size={15} aria-hidden="true" />
            Discussions
          </Link>
        </div>
      </div>

      {zone.viewerCanModerate ? (
        <ZoneJoinRequests zoneSlug={zone.slug} requests={zone.joinRequests} />
      ) : null}

      {zone.archived ? (
        <div className="state-box state-denied" role="status">
          <h3>This Zone is archived</h3>
          <p>
            Archived Zones are read-only for members. New members cannot join and new activities
            cannot be created until the owner restores it.
          </p>
        </div>
      ) : null}

      {zone.coverUrl ? (
        <div className="zone-detail-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zone.coverUrl} alt={`${zone.name} cover`} />
        </div>
      ) : null}

      <div className="detail-grid">
        <div className="stack" style={{ gap: 22 }}>
          <Card>
            <div className="detail-section">
              <h2>About this Zone</h2>
              <p style={{ whiteSpace: "pre-line", margin: 0 }}>{zone.description}</p>
              <div className="zone-meta">
                <span className="inline-flex items-center gap-1">
                  <MapPin size={15} aria-hidden="true" />
                  {locationLabel}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users size={15} aria-hidden="true" />
                  {zone.memberCount} {zone.memberCount === 1 ? "member" : "members"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays size={15} aria-hidden="true" />
                  {zone.upcomingActivityCount} upcoming
                </span>
              </div>
            </div>
          </Card>

          <Card>
            <div className="detail-section">
              <h2>Safety guidance</h2>
              <p style={{ whiteSpace: "pre-line", margin: 0 }}>{zone.safetyGuidance}</p>
            </div>
          </Card>

          <Card>
            <div className="detail-section">
              <h2>Zone rules</h2>
              <ol className="rule-list">
                {zone.rules.map((rule) => (
                  <li key={rule.id} className="rule-item">
                    <strong>{rule.title}</strong>
                    <span>{rule.body}</span>
                  </li>
                ))}
              </ol>
            </div>
          </Card>

          <Card>
            <div className="detail-section">
              <div className="section-title-row">
                <h2>Upcoming activities</h2>
                {zone.viewerCanCreateActivity && !zone.archived ? (
                  <Link
                    href={`/activities/new?zone=${zone.id}`}
                    className={cn(buttonVariants({ variant: "primary", size: "sm" }))}
                  >
                    <Plus size={15} aria-hidden="true" />
                    Create activity
                  </Link>
                ) : null}
                {viewerCanCreateQuest ? (
                  <Link
                    href={`/quests?zoneId=${zone.id}`}
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    Create quest
                  </Link>
                ) : null}
              </div>
              {activities.items.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  No upcoming activities yet.
                </p>
              ) : (
                <div className="activity-list">
                  {activities.items.map((activity) => (
                    <ActivityCard key={activity.id} activity={activity} />
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        <aside className="stack" style={{ gap: 18 }}>
          <Card>
            <div className="detail-section">
              <h2>Your membership</h2>
              <ZoneActions zone={zone} />
              <Link
                className="btn btn-primary btn-block"
                href={`/games?zone=${encodeURIComponent(zone.slug)}`}
              >
                Zone games
              </Link>
            </div>
          </Card>

          <Card>
            <div className="detail-section">
              <h2>Leaders & moderators</h2>
              <ul className="person-list">
                {zone.roleHolders.map((person) => (
                  <li key={person.userId} className="person-row">
                    <Avatar src={person.image} name={person.displayName} size="sm" />
                    <div className="person-row-text">
                      <Link href={`/u/${person.username}`}>{person.displayName}</Link>
                      <small>
                        @{person.username} · {ZONE_ROLE_LABELS[person.role]}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </Card>

          {zone.members ? (
            <Card>
              <div className="detail-section">
                <h2>Members</h2>
                <ul className="person-list">
                  {zone.members.map((person) => (
                    <li key={person.userId} className="person-row">
                      <Avatar src={person.image} name={person.displayName} size="sm" />
                      <div className="person-row-text">
                        <Link href={`/u/${person.username}`}>{person.displayName}</Link>
                        <small>
                          @{person.username} · {ZONE_ROLE_LABELS[person.role]}
                        </small>
                      </div>
                    </li>
                  ))}
                </ul>
                {zone.memberCount > zone.members.length ? (
                  <p className="field-hint" style={{ margin: 0 }}>
                    Showing {zone.members.length} of {zone.memberCount} members.
                  </p>
                ) : null}
              </div>
            </Card>
          ) : (
            <Card>
              <div className="detail-section">
                <h2>Members</h2>
                <p className="muted" style={{ margin: 0 }}>
                  Member names are visible to members of this Zone only.
                </p>
                {!zone.viewerRole ? (
                  <p className="field-hint" style={{ margin: 0 }}>
                    Member count is public: {zone.memberCount}.
                  </p>
                ) : null}
              </div>
            </Card>
          )}

          <Card>
            <div className="detail-section">
              <h2>Owner</h2>
              <div className="person-row">
                <Avatar src={zone.owner.image} name={zone.owner.displayName} size="sm" />
                <div className="person-row-text">
                  {zone.owner.username ? (
                    <Link href={`/u/${zone.owner.username}`}>{zone.owner.displayName}</Link>
                  ) : (
                    <strong>{zone.owner.displayName}</strong>
                  )}
                  <small>Zone owner</small>
                </div>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

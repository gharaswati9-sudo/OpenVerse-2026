import Link from "next/link";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  ZONE_JOIN_POLICY_LABELS,
  ZONE_ROLE_LABELS,
  ZONE_VISIBILITY_LABELS,
  type ZoneRole,
} from "@/modules/zones/policy";
import type { ZoneSummary } from "@/modules/zones/types";

interface ZoneCardProps {
  zone: ZoneSummary & { distanceBand?: { label: string } | null };
  viewerRole?: ZoneRole | null;
}

/** Shared Zone summary card used by Zones list, my Zones and Radar. */
export function ZoneCard({ zone }: ZoneCardProps) {
  const locationLabel = zone.isOnline ? "Online / global" : (zone.areaLabel ?? "Area not set");
  return (
    <Link href={`/zones/${zone.slug}`} className="zone-card">
      <div className="zone-cover">
        {zone.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={zone.coverUrl} alt="" loading="lazy" />
        ) : (
          <div className="zone-cover-placeholder" aria-hidden="true">
            {zone.name.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>
      <div className="zone-card-body">
        <div className="zone-tags">
          <Badge tone="pink">{zone.category}</Badge>
          {zone.viewerRole ? <Badge tone="brand">{ZONE_ROLE_LABELS[zone.viewerRole]}</Badge> : null}
          {zone.visibility !== "public" ? (
            <Badge tone="ink">{ZONE_VISIBILITY_LABELS[zone.visibility]}</Badge>
          ) : null}
          {zone.archived ? <Badge tone="danger">Archived</Badge> : null}
          {zone.distanceBand ? <Badge tone="lilac">{zone.distanceBand.label}</Badge> : null}
        </div>
        <h3>{zone.name}</h3>
        <p className="muted">{zone.purpose}</p>
        <div className="zone-meta">
          <span className="inline-flex items-center gap-1">
            <MapPin size={14} aria-hidden="true" />
            {locationLabel}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users size={14} aria-hidden="true" />
            {zone.memberCount} {zone.memberCount === 1 ? "member" : "members"}
          </span>
          {zone.upcomingActivityCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <CalendarDays size={14} aria-hidden="true" />
              {zone.upcomingActivityCount} upcoming
            </span>
          ) : null}
          <span>{ZONE_JOIN_POLICY_LABELS[zone.joinPolicy]}</span>
        </div>
      </div>
    </Link>
  );
}

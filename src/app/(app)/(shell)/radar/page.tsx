import { ZoneNav } from "@/components/layout/ZoneNav";
import type { Metadata } from "next";
import { RadarClient } from "@/components/radar/RadarClient";
import { env } from "@/lib/env";
import { requireOnboardedSession } from "@/lib/session";
import * as discoveryService from "@/modules/discovery/service";

export const metadata: Metadata = {
  title: "Zone Radar",
};

interface RadarPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function RadarPage({ searchParams }: RadarPageProps) {
  const session = await requireOnboardedSession();
  const raw = await searchParams;
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string" && first.length > 0) query[key] = first;
  }
  const data = await discoveryService.getRadarPageData(session.userId, query);
  return (
    <div className="community-layout">
      <ZoneNav />
      <div className="page-head">
        <h1>Zone Radar</h1>
        <p className="lead">
          Choose a city or share your location once to find nearby Zones and activities.
        </p>
      </div>
      <RadarClient initial={data} mapTilerKey={env.NEXT_PUBLIC_MAPTILER_KEY ?? null} />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ActivityForm } from "@/components/activities/ActivityForm";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import * as zonesService from "@/modules/zones/service";

export const metadata: Metadata = {
  title: "Create an activity",
};

interface NewActivityPageProps {
  searchParams: Promise<{ zone?: string }>;
}

export default async function NewActivityPage({ searchParams }: NewActivityPageProps) {
  const session = await requireOnboardedSession();
  const { zone: preselect } = await searchParams;
  const mine = await zonesService.listMyZones(session.userId, null, 20);
  const details = await Promise.all(
    mine.items.map((summary) => zonesService.getZoneBySlug(session.userId, summary.slug)),
  );
  const zones = details
    .filter((detail): detail is NonNullable<typeof detail> => Boolean(detail))
    .filter((detail) => detail.viewerCanCreateActivity && !detail.archived)
    .map((detail) => ({ id: detail.id, name: detail.name, slug: detail.slug }));

  return (
    <div className="community-layout">
      <div className="community-head">
        <div>
          <h1>Create an activity</h1>
          <p className="lead">
            Activities belong to a Zone. You can host as an owner, leader, or a member whose Zone
            allows it. Add safety notes and decide who can see the exact venue.
          </p>
        </div>
        <Link href="/activities" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
          <ArrowLeft size={15} aria-hidden="true" />
          Back to Activities
        </Link>
      </div>
      {zones.length === 0 ? (
        <div className="state-box">
          <h3>You cannot create activities yet</h3>
          <p>
            You need to be an owner, leader, or a member with activity permission in an active Zone.
            Open a Zone or create your own first.
          </p>
          <Link href="/zones" className={cn(buttonVariants({ variant: "primary", size: "sm" }))}>
            Browse Zones
          </Link>
        </div>
      ) : (
        <Card>
          <ActivityForm zones={zones} initialZoneId={preselect ?? ""} />
        </Card>
      )}
    </div>
  );
}

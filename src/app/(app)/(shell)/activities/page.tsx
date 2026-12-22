import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ActivityList } from "@/components/activities/ActivityList";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import * as activitiesService from "@/modules/activities/service";

export const metadata: Metadata = {
  title: "Activities",
};

interface ActivitiesPageProps {
  searchParams: Promise<{ view?: string }>;
}

export default async function ActivitiesPage({ searchParams }: ActivitiesPageProps) {
  const session = await requireOnboardedSession();
  const { view: rawView } = await searchParams;
  const view = rawView === "mine" ? "mine" : "upcoming";
  const result = await activitiesService.listActivities(session.userId, { view, limit: 12 });

  return (
    <div className="community-layout">
      <div className="community-head">
        <div>
          <h1>Activities</h1>
          <p className="lead">
            Meetups and sessions hosted by Zones. RSVP to save your spot. Waitlists are not
            available yet, so a full activity shows as full.
          </p>
        </div>
        <Link
          href="/activities/new"
          className={cn(buttonVariants({ variant: "primary", size: "sm" }))}
        >
          <Plus size={16} aria-hidden="true" />
          Create activity
        </Link>
      </div>

      <div className="segmented" role="tablist" aria-label="Activity lists">
        <Link
          href="/activities"
          data-active={view === "upcoming"}
          role="tab"
          aria-selected={view === "upcoming"}
        >
          Upcoming
        </Link>
        <Link
          href="/activities?view=mine"
          data-active={view === "mine"}
          role="tab"
          aria-selected={view === "mine"}
        >
          Going or organizing
        </Link>
      </div>

      <ActivityList
        key={view}
        initialItems={result.items}
        initialCursor={result.nextCursor}
        view={view}
        emptyTitle={
          view === "mine"
            ? "No upcoming activities for you yet"
            : "No upcoming public activities yet"
        }
        emptyDescription={
          view === "mine"
            ? "RSVP to an activity or create one in a Zone you help run."
            : "Find something on Radar, or create an activity inside a Zone where you are a leader or the owner."
        }
      />

      <p className="field-hint">
        Looking for something nearby? Use{" "}
        <Link href="/radar" className="text-link">
          Radar
        </Link>{" "}
        to search by city, radius, date and accessibility.
      </p>
    </div>
  );
}

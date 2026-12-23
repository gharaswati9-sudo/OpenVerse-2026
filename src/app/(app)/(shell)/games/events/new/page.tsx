import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { GameEventForm } from "@/components/games/GameEventForm";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import * as gamesService from "@/modules/games/service";

export const metadata: Metadata = {
  title: "Schedule a game event",
};

interface NewGameEventPageProps {
  searchParams: Promise<{ game?: string; zone?: string }>;
}

export default async function NewGameEventPage({ searchParams }: NewGameEventPageProps) {
  const session = await requireOnboardedSession();
  const params = await searchParams;
  const [games, manageable] = await Promise.all([
    gamesService.listActiveGames(),
    gamesService.listManageableZones(session.userId),
  ]);
  const canHost = manageable.zones.length > 0 || manageable.isPlatformAdmin;

  return (
    <div className="page games-page">
      <div className="community-head">
        <div>
          <Link href="/games" className="text-link games-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            Games
          </Link>
          <h1>Schedule a game event</h1>
          <p className="lead">
            Pick a game and a window. Players get a fixed number of attempts, and every score is
            verified by replaying the run.
          </p>
        </div>
      </div>

      {games.length === 0 ? (
        <div className="state-box">
          <h3>No active games to schedule</h3>
          <p>A platform admin needs to activate at least one game in the catalog first.</p>
        </div>
      ) : !canHost ? (
        <div className="state-box state-denied">
          <h3>You cannot host a game event yet</h3>
          <p>
            You need to be an owner or leader of an active Zone, or a platform admin. Open a Zone
            you lead, or create your own first.
          </p>
          <Link href="/zones" className={cn(buttonVariants({ variant: "primary", size: "sm" }))}>
            Browse Zones
          </Link>
        </div>
      ) : (
        <Card>
          <GameEventForm
            games={games}
            zones={manageable.zones}
            isPlatformAdmin={manageable.isPlatformAdmin}
            initialGameId={params.game}
            initialZoneId={params.zone}
          />
        </Card>
      )}
    </div>
  );
}

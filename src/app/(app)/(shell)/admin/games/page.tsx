import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AdminGamesClient } from "@/components/games/AdminGamesClient";
import { DeniedState } from "@/components/states/DeniedState";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import * as gamesService from "@/modules/games/service";

export const metadata: Metadata = {
  title: "Game catalog admin",
};

export default async function AdminGamesPage() {
  const session = await requireOnboardedSession();
  const role = await gamesService.getViewerPlatformRole(session.userId);

  if (role !== "admin") {
    return (
      <div className="page games-page admin-games-page">
        <DeniedState
          title="Platform admin only"
          description="The game catalog is managed by Zonbify platform admins."
          action={{ href: "/games", label: "Back to games" }}
        />
      </div>
    );
  }

  const games = await gamesService.listAdminGames(session.userId);

  return (
    <div className="page games-page admin-games-page">
      <div className="community-head">
        <div>
          <Link href="/games" className="text-link games-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            Games
          </Link>
          <h1>Game catalog</h1>
          <p className="lead">
            Add games, edit rules or engine settings, and control which engines appear in the
            catalog. Existing event sessions keep the game snapshot they started with.
          </p>
        </div>
        <Link href="/games" className={cn(buttonVariants({ variant: "ghost" }))}>
          Public catalog
        </Link>
      </div>
      <AdminGamesClient initialGames={games} />
    </div>
  );
}

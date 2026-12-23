import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { EmptyState } from "@/components/states/EmptyState";
import { GameEventCard } from "@/components/games/GameEventCard";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import * as gamesService from "@/modules/games/service";
import {
  GAME_DIFFICULTY_LABELS,
  GAME_TYPE_LABELS,
  type GameEventSummary,
} from "@/modules/games/types";

export const metadata: Metadata = {
  title: "Games",
};

const SCOPES = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "all", label: "All" },
] as const;

type Scope = (typeof SCOPES)[number]["value"];

interface GamesPageProps {
  searchParams: Promise<{ scope?: string | string[] }>;
}

export default async function GamesPage({ searchParams }: GamesPageProps) {
  const session = await requireOnboardedSession();
  const params = await searchParams;
  const rawScope = Array.isArray(params.scope) ? params.scope[0] : params.scope;
  const scope: Scope = SCOPES.some((item) => item.value === rawScope)
    ? (rawScope as Scope)
    : "upcoming";

  const [games, page, platformRole] = await Promise.all([
    gamesService.listActiveGames(),
    gamesService.listGameEvents(session.userId, { scope, limit: 24 }),
    gamesService.getViewerPlatformRole(session.userId),
  ]);
  const events: GameEventSummary[] = page.items;

  return (
    <div className="page games-page">
      <header className="page-head games-page-head">
        <div>
          <h1>Quest games</h1>
          <p className="lead">
            Quick skill games with seasons of their own: play in Zone events, submit a run, and
            climb the verified scoreboard.
          </p>
        </div>
        <div className="games-page-actions">
          <Link href="/games/events/new" className={cn(buttonVariants({ variant: "primary" }))}>
            <Plus size={16} aria-hidden="true" />
            Host an event
          </Link>
          {platformRole === "admin" ? (
            <Link href="/admin/games" className={cn(buttonVariants({ variant: "ghost" }))}>
              Manage catalog
            </Link>
          ) : null}
        </div>
      </header>

      <section className="games-section" aria-labelledby="games-catalog-heading">
        <div className="section-head">
          <h2 id="games-catalog-heading">Game catalog</h2>
          <span className="muted">{games.length} active</span>
        </div>
        {games.length === 0 ? (
          <EmptyState
            title="No games are active yet"
            description="A platform admin can add or reactivate games in the game catalog."
          />
        ) : (
          <div className="game-catalog-grid">
            {games.map((game) => (
              <article key={game.id} className="game-catalog-card">
                <div className="zone-tags">
                  <Badge tone="pink">{GAME_TYPE_LABELS[game.gameType]}</Badge>
                  <Badge tone="lilac">{GAME_DIFFICULTY_LABELS[game.difficulty]}</Badge>
                </div>
                <h3>{game.name}</h3>
                <p>{game.description}</p>
                <div className="game-catalog-card-actions">
                  <Link
                    href={`/games/${game.slug}`}
                    className={cn(buttonVariants({ variant: "primary", size: "sm" }))}
                  >
                    View game
                  </Link>
                  <Link
                    href={`/games/events/new?game=${game.id}`}
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                  >
                    Host event
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="games-section" aria-labelledby="games-events-heading">
        <div className="section-head games-events-head">
          <div>
            <h2 id="games-events-heading">Game events</h2>
            <p className="muted">Zone events and platform-wide challenges you can see.</p>
          </div>
          <nav className="games-scope-tabs" aria-label="Event timeframe">
            {SCOPES.map((item) => (
              <Link
                key={item.value}
                href={item.value === "upcoming" ? "/games" : `/games?scope=${item.value}`}
                className={item.value === scope ? "games-scope-tab is-active" : "games-scope-tab"}
                aria-current={item.value === scope ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        {events.length === 0 ? (
          <EmptyState
            title={scope === "past" ? "No past events yet" : "No game events yet"}
            description="Host a short challenge in your Zone, or check back when a platform event is announced."
            action={{ href: "/games/events/new", label: "Host an event" }}
            mascot={false}
          />
        ) : (
          <div className="game-event-list">
            {events.map((event) => (
              <GameEventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

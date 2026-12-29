import { RankedPlay } from "@/components/games/RankedPlay";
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
import { GAME_DIFFICULTY_LABELS, type GameEventSummary } from "@/modules/games/types";

export const metadata: Metadata = {
  title: "Games",
};

const SCOPES = [
  { value: "upcoming", label: "Live & upcoming" },
  { value: "past", label: "Past" },
  { value: "all", label: "All" },
] as const;

type Scope = (typeof SCOPES)[number]["value"];

interface GamesPageProps {
  searchParams: Promise<{ scope?: string | string[]; zone?: string; cursor?: string }>;
}

export default async function GamesPage({ searchParams }: GamesPageProps) {
  const session = await requireOnboardedSession();
  const params = await searchParams;
  const rawScope = Array.isArray(params.scope) ? params.scope[0] : params.scope;
  const scope: Scope = SCOPES.some((item) => item.value === rawScope)
    ? (rawScope as Scope)
    : "upcoming";

  const zoneSlug =
    typeof params.zone === "string" && /^[a-z0-9-]{1,64}$/.test(params.zone)
      ? params.zone
      : undefined;
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
  const solo = !zoneSlug && !rawScope;
  const filters = zoneSlug ? { zoneSlug } : {};
  const [{ games, daily }, page, manageable] = await Promise.all([
    (async () => {
      const games = solo ? await gamesService.listActiveGames() : [];
      const daily = await gamesService.dailyBests(session.userId, games);
      return { games, daily };
    })(),
    solo
      ? { items: [], nextCursor: null }
      : gamesService
          .listGameEvents(session.userId, { scope, limit: 24, ...filters, cursor })
          .catch((error) => {
            if (!cursor || error.code !== "INVALID_INPUT") throw error;
            return gamesService.listGameEvents(session.userId, { scope, limit: 24, ...filters });
          }),
    gamesService.listManageableZones(session.userId),
  ]);
  const events: GameEventSummary[] = page.items;

  const selected = manageable.zones.find((zone) => zone.slug === zoneSlug);
  const canHost = zoneSlug
    ? Boolean(selected)
    : manageable.isPlatformAdmin || manageable.zones.length > 0;
  function eventsUrl(value: Scope, next?: string) {
    const query = new URLSearchParams({ scope: value });
    if (zoneSlug) query.set("zone", zoneSlug);
    if (next) query.set("cursor", next);
    return "/games?" + query;
  }
  const hostUrl = "/games/events/new" + (selected ? "?zone=" + selected.id : "");
  return (
    <div className="page games-page">
      <header className="page-head games-page-head">
        <div>
          <h1>Games</h1>
          <p className="lead">
            {solo
              ? "20 ranked tries per game. Best score wins. Resets daily at midnight UTC."
              : "Join a challenge or check past results."}
          </p>
        </div>
        {(canHost || manageable.isPlatformAdmin) && (
          <div className="games-page-actions">
            {canHost && (
              <Link href={hostUrl} className={cn(buttonVariants({ variant: "primary" }))}>
                <Plus size={16} aria-hidden="true" />
                Host an event
              </Link>
            )}
            {manageable.isPlatformAdmin ? (
              <Link href="/admin/games" className={cn(buttonVariants({ variant: "ghost" }))}>
                Manage catalog
              </Link>
            ) : null}
          </div>
        )}
      </header>

      <nav className="zone-switch" aria-label="Game modes">
        <Link href="/games" aria-current={solo ? "page" : undefined}>
          Solo
        </Link>
        <Link href="/games?scope=upcoming" aria-current={!solo ? "page" : undefined}>
          Events
        </Link>
      </nav>
      {solo ? (
        <section className="games-section" aria-labelledby="games-catalog-heading">
          <div className="section-head">
            <h2 id="games-catalog-heading">Choose a game</h2>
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
                    <span className="game-mark" aria-hidden="true">
                      {
                        {
                          "2048": "2x",
                          memory_match: "AA",
                          sliding_puzzle: "123",
                          tic_tac_toe: "XO",
                        }[game.gameType]
                      }
                    </span>
                    <Badge tone="lilac">{GAME_DIFFICULTY_LABELS[game.difficulty]}</Badge>
                  </div>
                  <h3>{game.name}</h3>
                  <p>
                    {game.gameType === "tic_tac_toe"
                      ? "Get three in a row against Sparky."
                      : game.description}
                  </p>
                  {daily.has(game.id) && (
                    <Link
                      className="text-link"
                      href={`/games/events/${daily.get(game.id)?.id}#standings`}
                    >
                      Leaderboard{" "}
                      {daily.get(game.id)?.best_score != null && (
                        <> / Best {daily.get(game.id)?.best_score}</>
                      )}
                    </Link>
                  )}
                  <div className="game-catalog-card-actions">
                    <RankedPlay slug={game.slug} />
                    <Link href={`/games/${game.slug}/practice`} className="btn btn-default btn-sm">
                      Practice
                    </Link>
                    <Link
                      href={`/games/${game.slug}`}
                      className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                    >
                      Rules & events
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="games-section" aria-labelledby="games-events-heading">
          <div className="section-head games-events-head">
            <div>
              <h2 id="games-events-heading">Game events</h2>
              <p className="muted">
                {zoneSlug ? (
                  <>
                    Filtered to {events[0]?.zoneName ?? selected?.name ?? zoneSlug}.{" "}
                    <Link href="/games?scope=upcoming">All Zones</Link>
                  </>
                ) : (
                  <Link href="/games#games-catalog-heading">Browse solo games</Link>
                )}
              </p>
            </div>
            <nav className="games-scope-tabs" aria-label="Event timeframe">
              {SCOPES.map((item) => (
                <Link
                  key={item.value}
                  href={eventsUrl(item.value)}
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
              description={
                scope === "past"
                  ? "Completed events will appear here."
                  : canHost
                    ? "Choose a game and set a time for your group."
                    : "Explore other Zones to find a challenge."
              }
              action={
                scope === "past"
                  ? { href: eventsUrl("upcoming"), label: "Live & upcoming" }
                  : canHost
                    ? { href: hostUrl, label: "Host an event" }
                    : {
                        href: zoneSlug ? "/games?scope=upcoming" : "/zones",
                        label: zoneSlug ? "All events" : "Find a Zone",
                      }
              }
              mascot={false}
            />
          ) : (
            <div className="game-event-list">
              {events.map((event) => (
                <GameEventCard key={event.id} event={event} />
              ))}
            </div>
          )}
          <div className="row">
            {cursor && <Link href={eventsUrl(scope)}>First page</Link>}
            {page.nextCursor && (
              <Link className="btn btn-default" href={eventsUrl(scope, page.nextCursor)}>
                More events
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

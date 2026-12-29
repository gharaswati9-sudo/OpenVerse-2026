import { RankedPlay } from "@/components/games/RankedPlay";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { GameEventCard } from "@/components/games/GameEventCard";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import * as gamesService from "@/modules/games/service";
import { GAME_DIFFICULTY_LABELS, GAME_TYPE_LABELS } from "@/modules/games/types";

interface GamePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: GamePageProps): Promise<Metadata> {
  const { slug } = await params;
  return { title: `${decodeURIComponent(slug)} — Quest games` };
}

export default async function GameDetailPage({ params }: GamePageProps) {
  const { slug } = await params;
  const session = await requireOnboardedSession();
  const game = await gamesService.getActiveGameBySlug(slug);
  if (!game) notFound();

  const [upcoming, past, manageable] = await Promise.all([
    gamesService.listGameEvents(session.userId, {
      gameSlug: game.slug,
      scope: "upcoming",
      limit: 12,
    }),
    gamesService.listGameEvents(session.userId, { gameSlug: game.slug, scope: "past", limit: 12 }),
    gamesService.listManageableZones(session.userId),
  ]);
  const canHost = manageable.isPlatformAdmin || manageable.zones.length > 0;

  return (
    <div className="page games-page">
      <div className="community-head">
        <div>
          <Link href="/games" className="text-link games-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            All games
          </Link>
          <h1>{game.name}</h1>
          <RankedPlay slug={game.slug} />
          <Link className="btn btn-primary" href={`/games/${game.slug}/practice`}>
            Practice solo
          </Link>
          <div className="zone-tags" style={{ marginTop: 8 }}>
            <Badge tone="pink">{GAME_TYPE_LABELS[game.gameType]}</Badge>
            <Badge tone="lilac">{GAME_DIFFICULTY_LABELS[game.difficulty]}</Badge>
          </div>
        </div>
        {canHost && (
          <Link
            href={`/games/events/new?game=${game.id}`}
            className={cn(buttonVariants({ variant: "primary" }))}
          >
            <Plus size={16} aria-hidden="true" />
            Host an event
          </Link>
        )}
      </div>

      <div className="detail-grid">
        <div className="stack" style={{ gap: 22 }}>
          <Card>
            <div className="detail-section">
              <h2>About this game</h2>
              <p style={{ whiteSpace: "pre-line", margin: 0 }}>{game.description}</p>
            </div>
          </Card>
          <Card>
            <div className="detail-section">
              <h2>How to play</h2>
              <p style={{ whiteSpace: "pre-line", margin: 0 }}>{game.rules}</p>
            </div>
          </Card>
          <Card>
            <div className="detail-section">
              <h2>Upcoming events</h2>
              {upcoming.items.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  No upcoming events use this game yet.
                </p>
              ) : (
                <div className="game-event-list">
                  {upcoming.items.map((event) => (
                    <GameEventCard key={event.id} event={event} />
                  ))}
                </div>
              )}
            </div>
          </Card>
          {past.items.length > 0 ? (
            <Card>
              <div className="detail-section">
                <h2>Past events</h2>
                <div className="game-event-list">
                  {past.items.map((event) => (
                    <GameEventCard key={event.id} event={event} />
                  ))}
                </div>
              </div>
            </Card>
          ) : null}
        </div>

        <aside className="stack" style={{ gap: 18 }}>
          <Card>
            <div className="detail-section">
              <h2>Play it in an event</h2>
              <p className="muted" style={{ margin: 0 }}>
                Practice as often as you like. Only verified event scores count toward rankings.
              </p>
              <Link
                href="/games"
                className={cn(buttonVariants({ variant: "primary", block: true }))}
              >
                Find an open event
              </Link>
              {canHost && (
                <Link
                  href={`/games/events/new?game=${game.id}`}
                  className={cn(buttonVariants({ variant: "ghost", block: true }))}
                >
                  Schedule one in your Zone
                </Link>
              )}
            </div>
          </Card>
          <Card>
            <div className="detail-section">
              <h2>Fair play</h2>
              <p className="field-hint" style={{ margin: 0 }}>
                Runs use a saved seed and a move log. Scores are replayed on the server before they
                count, and organizers can cancel an event if needed.
              </p>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

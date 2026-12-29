import { RefreshStandings } from "@/components/games/RefreshStandings";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { GamePlayer } from "@/components/games/GamePlayer";
import { requireOnboardedSession } from "@/lib/session";
import * as gamesService from "@/modules/games/service";

interface GamePlayPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: GamePlayPageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Play game event ${id.slice(0, 8)}` };
}

export default async function GameEventPlayPage({ params }: GamePlayPageProps) {
  const { id } = await params;
  const session = await requireOnboardedSession();
  const detail = await gamesService.getGameEventDetail(session.userId, id);
  if (!detail) notFound();

  return (
    <div className="page games-page game-play-page">
      <div className="community-head">
        <div>
          <Link href={`/games/events/${detail.id}`} className="text-link games-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            Event details
          </Link>
          <h1>{detail.game.name}</h1>
        </div>
      </div>
      <GamePlayer key={detail.id} detail={detail} />
      <section id="leaderboard" className="game-player-panel">
        <div className="section-head">
          <h2>Leaderboard</h2>
          <RefreshStandings />
          <Link href={`/games/events/${detail.id}#standings`}>Top 100</Link>
        </div>
        {detail.standings.length === 0 ? (
          <p>Submit a completed round to set the first score.</p>
        ) : (
          <ol className="solo-ranks">
            {detail.standings.slice(0, 10).map((row) => (
              <li key={row.scoreId} aria-current={row.isViewer ? "true" : undefined}>
                <span>
                  #{row.rank} {row.displayName}
                  {row.isViewer ? " (you)" : ""}
                </span>
                <strong>{row.bestScore}</strong>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

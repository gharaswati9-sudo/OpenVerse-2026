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
            {detail.title}
          </Link>
          <h1>{detail.game.name}</h1>
        </div>
      </div>
      <GamePlayer detail={detail} />
    </div>
  );
}

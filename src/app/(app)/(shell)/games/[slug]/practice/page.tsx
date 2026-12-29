import { RankedPlay } from "@/components/games/RankedPlay";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOnboardedSession } from "@/lib/session";
import { getActiveGameBySlug } from "@/modules/games/service";
import { Practice } from "@/components/games/Practice";

export default async function PracticePage({ params }: { params: Promise<{ slug: string }> }) {
  await requireOnboardedSession();
  const game = await getActiveGameBySlug((await params).slug);
  if (!game) notFound();
  return (
    <div className="page games-page game-play-page">
      <Link href="/games" className="text-link">
        All games
      </Link>
      <h1>{game.name}</h1>
      <RankedPlay slug={game.slug} />
      <Practice key={game.id} game={game} seed={randomUUID()} />
      <p>{game.rules}</p>
    </div>
  );
}

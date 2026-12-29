import type { Metadata } from "next";
import { requireOnboardedSession } from "@/lib/session";
import {
  QuestLoopClient,
  type QuestItem,
  type QuestProblemItem,
  type QuestZoneOption,
} from "@/components/quests/QuestLoopClient";
import * as questsService from "@/modules/quests/service";
import { getStorageConfig } from "@/lib/storage";

export const metadata: Metadata = {
  title: "Quests",
};

interface QuestsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function QuestsPage({ searchParams }: QuestsPageProps) {
  const session = await requireOnboardedSession();
  const raw = await searchParams;
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string" && first.length > 0) query[key] = first;
  }
  const [problemList, questList, zones] = await Promise.all([
    questsService.listProblems(session.userId),
    questsService.listQuests(session.userId),
    questsService.listZoneOptions(session.userId),
  ]);

  return (
    <div className="page quest-page">
      <header className="page-head">
        <h1>Quests</h1>
        <p className="lead">
          Quests are community challenges. Pick one, join its Zone and submit your work for review.
        </p>
      </header>
      <QuestLoopClient
        key={query.zoneId ?? query.view ?? "problems"}
        showQuests={query.view === "quests"}
        zones={zones as QuestZoneOption[]}
        problems={problemList.items as QuestProblemItem[]}
        quests={questList.items as unknown as QuestItem[]}
        uploadsEnabled={getStorageConfig() !== null}
        initialZoneId={query.zoneId ?? null}
      />
    </div>
  );
}

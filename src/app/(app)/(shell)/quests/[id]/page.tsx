import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOnboardedSession } from "@/lib/session";
import { QuestDetailClient } from "@/components/quests/QuestDetailClient";
import { SafetyNotice } from "@/components/safety/SafetyNotice";
import * as questsService from "@/modules/quests/service";
import { getStorageConfig } from "@/lib/storage";

interface QuestPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: QuestPageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Quest ${id.slice(0, 8)}` };
}

export default async function QuestDetailPage({ params }: QuestPageProps) {
  const { id } = await params;
  const session = await requireOnboardedSession();
  const detail = await questsService.getQuestDetail(session.userId, id);
  if (!detail) notFound();

  return (
    <div className="page quest-page">
      {detail.format !== "online" ? <SafetyNotice /> : null}
      <QuestDetailClient
        detail={detail}
        viewerId={session.userId}
        uploadsEnabled={getStorageConfig() !== null}
      />
    </div>
  );
}

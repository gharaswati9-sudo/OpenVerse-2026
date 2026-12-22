import type { Metadata } from "next";
import { PhasePlaceholder } from "@/components/states/PlannedCard";

export const metadata: Metadata = {
  title: "Quests",
};

export default function QuestsPage() {
  return (
    <PhasePlaceholder
      phase={3}
      title="Quests"
      description="Turn real problems into structured quests with teams, evidence, review and fair voting. This page will open in Phase 3."
      cards={[
        {
          icon: "💡",
          title: "Problem board",
          description:
            "Submit, refine and support problems; leaders convert suitable ones into quests.",
        },
        {
          icon: "🤝",
          title: "Quests and teams",
          description: "One-time quests with a clear lifecycle, locked rules and manual teams.",
        },
        {
          icon: "🏆",
          title: "Submissions and XP",
          description:
            "Evidence review, one vote per voter, auditable results and XP with a source.",
        },
      ]}
    />
  );
}

import type { Metadata } from "next";
import { PhasePlaceholder } from "@/components/states/PlannedCard";

export const metadata: Metadata = {
  title: "Learn",
};

export default function LearnPage() {
  return (
    <PhasePlaceholder
      phase="after-5"
      title="Learn"
      description="Skill Paths, curated resources, practice quests and mentor review are planned for Release 2 after the pilot."
      cards={[
        {
          icon: "📚",
          title: "Skill Paths",
          description: "Curated learning paths with practice quests and peer help.",
        },
        {
          icon: "🧑‍🏫",
          title: "Mentor review",
          description: "Mentors act only within their assigned program and review evidence.",
        },
        {
          icon: "🧭",
          title: "Need help now?",
          description:
            "Until Learn opens, pick interests and skills in your profile so future recommendations are ready.",
        },
      ]}
    />
  );
}

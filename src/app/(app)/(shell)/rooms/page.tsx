import type { Metadata } from "next";
import { PhasePlaceholder } from "@/components/states/PlannedCard";

export const metadata: Metadata = {
  title: "Focus Rooms",
};

export default function RoomsPage() {
  return (
    <PhasePlaceholder
      phase={4}
      title="Zone Rooms"
      description="Focus together with a shared timer, goals and a participant list. No camera or microphone. This page will open in Phase 4."
      cards={[
        {
          icon: "⏱️",
          title: "Shared timer",
          description: "Start a focus session with a shared goal and a simple participant list.",
        },
        {
          icon: "🎯",
          title: "Goals and sessions",
          description: "Keep sessions lightweight with polling or SSE in the pilot.",
        },
        {
          icon: "🚫",
          title: "No camera or mic",
          description: "Audio and video are not part of the pilot and stay behind a later flag.",
        },
      ]}
    />
  );
}

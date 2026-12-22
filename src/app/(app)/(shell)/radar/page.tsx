import type { Metadata } from "next";
import { PhasePlaceholder } from "@/components/states/PlannedCard";

export const metadata: Metadata = {
  title: "Zone Radar",
};

export default function RadarPage() {
  return (
    <PhasePlaceholder
      phase={2}
      title="Zone Radar"
      description="Discover Zones around you with manual city selection or opt-in one-shot location. Always list-first and approximate."
      cards={[
        {
          icon: "🗺️",
          title: "Map and list",
          description:
            "Map and equal list view with categories, radius and online/offline filters.",
        },
        {
          icon: "📍",
          title: "Coarse location only",
          description:
            "Manual city first, optional one-shot geolocation and distance bands, never exact coordinates.",
        },
        {
          icon: "🔒",
          title: "People radar off by default",
          description: "The people layer needs explicit opt-in and can be turned off at any time.",
        },
      ]}
    />
  );
}

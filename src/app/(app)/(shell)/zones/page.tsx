import type { Metadata } from "next";
import { PhasePlaceholder } from "@/components/states/PlannedCard";

export const metadata: Metadata = {
  title: "Zones",
};

export default function ZonesPage() {
  return (
    <PhasePlaceholder
      phase={2}
      title="Zones"
      description="Zones are persistent communities with clear purposes, roles and rules. This page will open in Phase 2."
      cards={[
        {
          icon: "🏘️",
          title: "Create and join Zones",
          description:
            "Create a Zone with visibility and join policy, join, leave, mute or invite people.",
        },
        {
          icon: "🛡️",
          title: "Roles and safety",
          description: "Owners, leaders and moderators with report, block and mute actions.",
        },
        {
          icon: "📜",
          title: "Zone pages",
          description:
            "Purpose, active opportunities, rules, leaders and member count on one clear page.",
        },
      ]}
    />
  );
}

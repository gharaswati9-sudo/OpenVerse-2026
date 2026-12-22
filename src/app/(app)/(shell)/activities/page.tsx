import type { Metadata } from "next";
import { PhasePlaceholder } from "@/components/states/PlannedCard";

export const metadata: Metadata = {
  title: "Activities",
};

export default function ActivitiesPage() {
  return (
    <PhasePlaceholder
      phase={2}
      title="Activities"
      description="Meetups and sessions hosted by Zones. RSVP and attendance arrive in Phase 2."
      cards={[
        {
          icon: "📅",
          title: "Create and RSVP",
          description:
            "Online, offline or hybrid activities with capacity, host and cancellation policy.",
        },
        {
          icon: "📍",
          title: "Safe venues",
          description:
            "Approximate area in public; exact venue details only when the host allows it.",
        },
        {
          icon: "✅",
          title: "Manual attendance",
          description: "Organizers check attendance manually. No covert location verification.",
        },
      ]}
    />
  );
}

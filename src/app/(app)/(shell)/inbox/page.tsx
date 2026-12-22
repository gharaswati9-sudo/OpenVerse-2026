import type { Metadata } from "next";
import { PhasePlaceholder } from "@/components/states/PlannedCard";

export const metadata: Metadata = {
  title: "Inbox",
};

export default function InboxPage() {
  return (
    <PhasePlaceholder
      phase={4}
      title="Inbox"
      description="Notifications for updates, mentions and moderation outcomes arrive in Phase 4."
      cards={[
        {
          icon: "🔔",
          title: "Persisted notifications",
          description:
            "In-app notifications that stay in one place, with email delivered from an outbox.",
        },
        {
          icon: "⚙️",
          title: "Notification preferences",
          description: "Choose what you get notified about and turn categories off.",
        },
        {
          icon: "📰",
          title: "Zone activity",
          description: "Zone posts and comments appear here once communication ships.",
        },
      ]}
    />
  );
}

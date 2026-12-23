import type { Metadata } from "next";
import { InboxClient } from "@/components/communication/InboxClient";
import { requireOnboardedSession } from "@/lib/session";
import * as communicationService from "@/modules/communication/service";

export const metadata: Metadata = {
  title: "Inbox",
};

export default async function InboxPage() {
  const session = await requireOnboardedSession();
  const [list, preferences] = await Promise.all([
    communicationService.listNotifications(session.userId, { filter: "all", limit: 20 }),
    communicationService.getNotificationPreferences(session.userId),
  ]);

  return (
    <div className="community-layout">
      <div className="community-head">
        <div>
          <h1>Inbox</h1>
          <p className="lead">
            Updates from your Zones, events, quests and moderation outcomes stay here until you
            clear them.
          </p>
        </div>
      </div>
      <InboxClient
        initialNotifications={list.items}
        initialNextCursor={list.nextCursor}
        initialUnreadCount={list.unreadCount}
        initialPreferences={preferences}
      />
    </div>
  );
}

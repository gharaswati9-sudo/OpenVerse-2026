import { cookies } from "next/headers";
import { requireOnboardedSession } from "@/lib/session";
import { AppShell } from "@/components/layout/AppShell";
import { listActiveAnnouncements } from "@/modules/moderation/service";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const announcementsPromise = listActiveAnnouncements();
  const session = await requireOnboardedSession();
  const displayName = session.name ?? session.username ?? "Zonbify member";
  const cookieStore = await cookies();
  const initialCollapsed = cookieStore.get("zb_sidebar")?.value === "1";
  const announcements = (await announcementsPromise).map((item) => ({
    id: item.id,
    body: item.body,
    tone: item.tone,
  }));
  return (
    <AppShell
      name={displayName}
      username={session.username ?? "member"}
      image={session.image}
      platformRole={session.platformRole}
      initialCollapsed={initialCollapsed}
      announcements={announcements}
    >
      {children}
    </AppShell>
  );
}

import { cookies } from "next/headers";
import { requireOnboardedSession } from "@/lib/session";
import { AppShell } from "@/components/layout/AppShell";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const session = await requireOnboardedSession();
  const displayName = session.name ?? session.username ?? "Zonbify member";
  const cookieStore = await cookies();
  const initialCollapsed = cookieStore.get("zb_sidebar")?.value === "1";
  return (
    <AppShell
      name={displayName}
      username={session.username ?? "member"}
      image={session.image}
      initialCollapsed={initialCollapsed}
    >
      {children}
    </AppShell>
  );
}

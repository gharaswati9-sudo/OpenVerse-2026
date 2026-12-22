import { requireSession } from "@/lib/session";

export default async function AppGroupLayout({ children }: { children: React.ReactNode }) {
  await requireSession();
  return children;
}

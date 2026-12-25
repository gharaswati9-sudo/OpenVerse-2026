import "server-only";
import { cache } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import { auth } from "@/auth";
import { logEvent } from "@/lib/observability";
import { getAccountStanding, isAccountDeleted, isActivelySuspended } from "@/lib/account-status";

export interface AppSession {
  userId: string;
  email: string | null;
  name: string | null;
  image: string | null;
  username: string | null;
  onboardedAt: string | null;
  platformRole: "member" | "moderator" | "admin";
  accountState?: {
    suspended: boolean;
    deleted: boolean;
    discoveryRestricted: boolean;
  };
}

export const getAppSession = cache(async (): Promise<AppSession | null> => {
  let session;
  try {
    session = await auth();
  } catch (error) {
    unstable_rethrow(error);
    const code = error instanceof Error ? error.name : "unknown";
    logEvent("error", "session.auth_lookup_failed", { errorName: code });
    return null;
  }
  if (!session?.user?.id) return null;
  return {
    userId: session.user.id,
    email: session.user.email ?? null,
    name: session.user.name ?? null,
    image: session.user.image ?? null,
    username: session.user.username ?? null,
    onboardedAt: session.user.onboardedAt ?? null,
    platformRole: session.user.platformRole ?? "member",
    ...(session.user.accountState ? { accountState: session.user.accountState } : {}),
  };
});

export async function requireSession(): Promise<AppSession> {
  const session = await getAppSession();
  if (!session) redirect("/signin");
  if (session.accountState) {
    if (session.accountState.deleted) redirect("/signin");
    if (session.accountState.suspended) redirect("/suspended");
    return session;
  }
  const standing = await getAccountStanding(session.userId);
  if (isAccountDeleted(standing)) redirect("/signin");
  if (isActivelySuspended(standing)) redirect("/suspended");
  return session;
}

export async function requireOnboardedSession(): Promise<AppSession> {
  const session = await requireSession();
  if (!session.onboardedAt || !session.username) redirect("/onboarding");
  return session;
}

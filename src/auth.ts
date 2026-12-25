import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { env, googleAuthConfigured } from "@/lib/env";
import { getPool } from "@/lib/db";
import { createAuthAdapter } from "@/lib/auth-adapter";

const googleRedirectProxyUrl = env.AUTH_GOOGLE_REDIRECT_URI?.replace(
  /\/api\/auth\/callback\/google\/?$/,
  "",
);

const providers = googleAuthConfigured
  ? [
      Google({
        clientId: env.AUTH_GOOGLE_CLIENT_ID,
        clientSecret: env.AUTH_GOOGLE_CLIENT_SECRET,
        redirectProxyUrl: googleRedirectProxyUrl || undefined,
        authorization: {
          params: { scope: "openid email profile" },
        },
      }),
    ]
  : [];

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: createAuthAdapter(getPool()),
  session: {
    strategy: "database",
    maxAge: 60 * 60 * 24 * 30,
  },
  secret: env.AUTH_SECRET,
  trustHost: true,
  providers,
  pages: {
    signIn: "/signin",
    error: "/signin",
  },
  callbacks: {
    session({ session, user }) {
      if (session.user) {
        const account = user as typeof user & {
          suspended_until?: Date | string | null;
          deleted_at?: Date | string | null;
          anonymized_at?: Date | string | null;
          discovery_restricted_until?: Date | string | null;
        };
        const now = Date.now();
        const activeUntil = (value: Date | string | null | undefined) =>
          Boolean(value && new Date(value).getTime() > now);
        session.user.id = user.id;
        session.user.username = user.username ?? null;
        session.user.onboardedAt = user.onboarded_at ?? null;
        session.user.platformRole = user.platform_role ?? "member";
        session.user.accountState = {
          suspended: activeUntil(account.suspended_until),
          deleted: Boolean(account.deleted_at || account.anonymized_at),
          discoveryRestricted: activeUntil(account.discovery_restricted_until),
        };
      }
      return session;
    },
  },
});

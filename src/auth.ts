import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import PostgresAdapter from "@auth/pg-adapter";
import { env, googleAuthConfigured } from "@/lib/env";
import { getPool } from "@/lib/db";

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
  adapter: PostgresAdapter(getPool()),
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
        session.user.id = user.id;
        session.user.username = user.username ?? null;
        session.user.onboardedAt = user.onboarded_at ?? null;
        session.user.platformRole = user.platform_role ?? "member";
      }
      return session;
    },
  },
});

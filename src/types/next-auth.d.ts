import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      username: string | null;
      onboardedAt: string | null;
      platformRole: "member" | "moderator" | "admin";
    } & DefaultSession["user"];
  }
}

declare module "@auth/core/adapters" {
  interface AdapterUser {
    username?: string | null;
    onboarded_at?: string | null;
    platform_role?: "member" | "moderator" | "admin";
  }
}

declare module "next-auth/adapters" {
  interface AdapterUser {
    username?: string | null;
    onboarded_at?: string | null;
    platform_role?: "member" | "moderator" | "admin";
  }
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { googleSignInAction } from "@/app/(auth)/signin/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { googleAuthConfigured } from "@/lib/env";
import { getAppSession } from "@/lib/session";
import { getAccountStanding, isActivelySuspended } from "@/lib/account-status";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Sign in",
};

const ERROR_MESSAGES: Record<string, string> = {
  OAuthAccountNotLinked: "That email is already linked to another sign-in method.",
  OAuthCallback: "Google sign-in could not finish. Check the app configuration and try again.",
  OAuthSignin: "Could not start Google sign-in. Check the app configuration and try again.",
  Configuration: "Google sign-in is not configured correctly on this server.",
  AccessDenied: "Google sign-in was cancelled or blocked.",
};

interface SignInPageProps {
  searchParams: Promise<{ error?: string | string[] }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const session = await getAppSession();
  if (session) {
    const standing = await getAccountStanding(session.userId);
    if (isActivelySuspended(standing)) redirect("/suspended");
    redirect(session.onboardedAt && session.username ? "/home" : "/onboarding");
  }
  const params = await searchParams;
  const errorCode = Array.isArray(params.error) ? params.error[0] : params.error;
  const errorMessage = errorCode
    ? (ERROR_MESSAGES[errorCode] ?? "Google sign-in did not complete. Try again.")
    : null;

  return (
    <main id="main-content" className="auth-page">
      <div className="auth-wrap">
        <div className="auth-card">
          <div className="auth-logo">
            <Image src="/brand/mark/zonbify-skull.png" alt="" width={88} height={88} priority />
            <span className="font-display">Zonbify</span>
          </div>
          <h1>Sign in to your Zone</h1>
          <p className="lead">
            Use Google to sign in. We only ask for your basic profile and email — no Drive, Gmail,
            Calendar or Contacts.
          </p>
          {errorMessage ? (
            <div className="form-status form-status-error auth-error" role="alert">
              {errorMessage}
            </div>
          ) : null}
          {googleAuthConfigured ? (
            <form action={googleSignInAction}>
              <Button type="submit" variant="primary" size="lg" block>
                Continue with Google
              </Button>
            </form>
          ) : (
            <div className="stack">
              <div className="form-status form-status-info" role="status">
                Google sign-in is almost ready. Add <code>AUTH_GOOGLE_CLIENT_ID</code> and{" "}
                <code>AUTH_GOOGLE_CLIENT_SECRET</code> to your server env (see{" "}
                <code>docs/get_env.md</code>), then restart the app.
              </div>
              <Button variant="primary" size="lg" block disabled aria-disabled="true">
                Continue with Google
              </Button>
            </div>
          )}
          <p className="auth-note">
            <ShieldCheck size={15} aria-hidden="true" /> 18+ pilot. Sessions use secure, HttpOnly
            cookies. By continuing you agree to follow the community guidelines.
          </p>
        </div>
        <div className="auth-alt">
          <Link href="/" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}

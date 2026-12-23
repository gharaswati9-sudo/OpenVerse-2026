import type { Metadata } from "next";
import Link from "next/link";
import { LogOut, UserRound } from "lucide-react";
import { signOutAction } from "@/app/actions/auth-actions";
import { PrivacyForm, UsernameForm } from "@/app/(app)/(shell)/settings/SettingsForms";
import { RightsPanel } from "@/components/rights/RightsPanel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/states/EmptyState";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import { getOwnProfile } from "@/modules/users/service";
import * as discoveryService from "@/modules/discovery/service";
import * as rightsService from "@/modules/rights/service";
import * as safetyService from "@/modules/safety/service";
import { SettingsLocation, SettingsSafetyLists } from "@/components/safety/SettingsSafety";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const session = await requireOnboardedSession();
  const [profile, location, safety, requests] = await Promise.all([
    getOwnProfile(session.userId),
    discoveryService.getLocationView(session.userId),
    safetyService.getSafetyOverview(session.userId),
    rightsService.listDataRequests(session.userId),
  ]);
  if (!profile) {
    return (
      <EmptyState
        title="Profile not found"
        description="Sign out and sign in again, or check your database connection."
        action={{ href: "/home", label: "Back home" }}
      />
    );
  }

  return (
    <div className="profile-layout">
      <div className="page-head">
        <h1>Settings</h1>
        <p className="lead">
          Manage your username, privacy, location discovery and account data rights.
        </p>
      </div>

      <div className="settings-grid">
        <Card>
          <div className="card-header">
            <h2 className="card-title">Username</h2>
            <p className="card-desc">Your public handle and profile link.</p>
          </div>
          <UsernameForm initialUsername={profile.user.username ?? ""} />
        </Card>

        <Card>
          <div className="card-header">
            <h2 className="card-title">Account</h2>
            <p className="card-desc">Signed in as {profile.user.email ?? "your Google account"}.</p>
          </div>
          <div className="stack">
            <Link
              href="/profile"
              className={cn(buttonVariants({ variant: "primary", size: "sm" }))}
            >
              <UserRound size={15} aria-hidden="true" />
              Edit profile
            </Link>
            <form action={signOutAction}>
              <Button type="submit" variant="ghost" size="sm">
                <LogOut size={15} aria-hidden="true" />
                Sign out
              </Button>
            </form>
          </div>
        </Card>
      </div>

      <Card>
        <SettingsLocation initialLocation={location} />
      </Card>

      <Card>
        <div className="card-header">
          <h2 className="card-title">Profile privacy</h2>
          <p className="card-desc">
            Pick who can see each profile field. Your exact location and private contact info are
            never part of your profile.
          </p>
        </div>
        <PrivacyForm initialPrivacy={profile.privacy} />
      </Card>

      <Card>
        <SettingsSafetyLists initialBlocked={safety.blocked} initialMutes={safety.mutes} />
      </Card>

      <Card>
        <RightsPanel initialRequests={requests} />
      </Card>
    </div>
  );
}

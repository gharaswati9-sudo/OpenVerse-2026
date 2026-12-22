import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { listAvailableSkills } from "@/modules/users/service";
import { suggestUsername } from "@/modules/auth/username";
import { OnboardingForm } from "@/app/(app)/onboarding/OnboardingForm";

export const metadata: Metadata = {
  title: "Set up your profile",
};

export default async function OnboardingPage() {
  const session = await requireSession();
  if (session.onboardedAt && session.username) {
    redirect("/home");
  }
  const availableSkills = await listAvailableSkills();
  const suggestedUsername = session.username ?? suggestUsername(session.name, session.email);

  return (
    <main id="main-content" className="app-main onboarding-page">
      <div className="onboarding-head">
        <div>
          <h1>Make your profile yours</h1>
          <p className="muted">
            Signed in as {session.email ?? "your Google account"}. Only your display name, username
            and 18+ confirmation are required. Everything else can be skipped and edited later.
          </p>
        </div>
        <div className="onboarding-aside">
          <Image
            src="/brand/mascot/zonbify-crew-400.png"
            alt="The Zonbify crew waving hello"
            width={180}
            height={180}
          />
          <p>Welcome to the crew</p>
        </div>
      </div>
      <OnboardingForm
        initialDisplayName={session.name ?? ""}
        initialUsername={suggestedUsername}
        availableSkills={availableSkills}
      />
    </main>
  );
}

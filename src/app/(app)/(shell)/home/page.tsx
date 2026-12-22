import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Settings, UserRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { PlannedCard } from "@/components/states/PlannedCard";
import { EmptyState } from "@/components/states/EmptyState";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import { getOwnProfile } from "@/modules/users/service";
import { SKILL_LEVEL_LABELS } from "@/modules/users/schema";

export const metadata: Metadata = {
  title: "Home",
};

export default async function HomePage() {
  const session = await requireOnboardedSession();
  const profile = await getOwnProfile(session.userId);

  if (!profile) {
    return (
      <EmptyState
        title="We could not find your profile"
        description="Sign out and sign in again, or check your database connection."
        action={{ href: "/settings", label: "Go to settings" }}
      />
    );
  }

  const { user, interests, skills } = profile;
  const displayName = user.displayName ?? user.name ?? "there";

  return (
    <div>
      <section className="home-hero">
        <div className="home-welcome">
          <Badge tone="sun">Phase 1 · Foundation</Badge>
          <h1>Hey {displayName.split(" ")[0]}, your Zone starts here</h1>
          <p className="lead">
            Your profile is ready. Zones, Radar, activities and quests are being built next, and you
            will show up as soon as they open.
          </p>
          <div className="row">
            <Link href="/profile" className={cn(buttonVariants({ variant: "primary" }))}>
              <UserRound size={17} aria-hidden="true" />
              View profile
            </Link>
            <Link href="/settings" className={cn(buttonVariants({ variant: "default" }))}>
              <Settings size={17} aria-hidden="true" />
              Privacy and settings
            </Link>
          </div>
        </div>
        <div className="home-mascot">
          <Image
            src="/brand/mascot/zonbify-crew-800.png"
            alt="The Zonbify crew hanging out"
            width={240}
            height={240}
            priority
          />
        </div>
      </section>

      <div className="grid">
        <Card>
          <Badge tone="pink">Your profile</Badge>
          <h2 className="card-title">@{user.username}</h2>
          <p>{user.bio ?? "Add a short bio so people know what you care about."}</p>
          <div className="stat-grid">
            <div className="stat">
              <strong>{interests.length}</strong>
              <span>Interests</span>
            </div>
            <div className="stat">
              <strong>{skills.length}</strong>
              <span>Skills</span>
            </div>
            <div className="stat">
              <strong>{user.links.length}</strong>
              <span>Links</span>
            </div>
          </div>
          <Link href="/profile" className="link-plain">
            Edit profile
          </Link>
        </Card>

        <Card>
          <Badge tone="lilac">Visibility</Badge>
          <h2 className="card-title">You control what shows</h2>
          <p>
            Each profile field has its own visibility. Your city or area is private by default, and
            your exact location is never stored on your profile.
          </p>
          <Link href="/settings" className="link-plain">
            Review privacy settings
          </Link>
        </Card>
      </div>

      <section className="home-section" aria-labelledby="coming-next">
        <div className="home-section-head">
          <h2 id="coming-next">What comes next</h2>
          <Badge tone="sun">Planned work</Badge>
        </div>
        <div className="grid">
          <PlannedCard
            phase={2}
            icon="🧭"
            title="Zone Radar and activities"
            description="Find public Zones near you or online, RSVP to activities and join communities with clear roles."
            detail="Private Zones and venue details stay protected by design."
          />
          <PlannedCard
            phase={3}
            icon="🏁"
            title="Quests, teams and proof"
            description="Turn problems into quests, team up, submit evidence and earn XP from real contributions."
            detail="One vote per person, no self-voting."
          />
          <PlannedCard
            phase={4}
            icon="⏱️"
            title="Focus rooms and communication"
            description="Shared focus timers, goals, Zone updates and a moderation queue with an audit trail."
            detail="No camera or microphone required."
          />
        </div>
      </section>

      <section className="home-section" aria-labelledby="skills-preview">
        <div className="home-section-head">
          <h2 id="skills-preview">Your skills</h2>
          <Link href="/profile" className="link-plain">
            Manage skills
          </Link>
        </div>
        {skills.length === 0 ? (
          <EmptyState
            title="No skills added yet"
            description="Add what you are learning or good at. Self-reported levels help teams welcome beginners."
            action={{ href: "/profile", label: "Add skills" }}
          />
        ) : (
          <Card>
            <ul className="skill-list">
              {skills.map((skill) => (
                <li key={skill.name} className="skill-row">
                  <span>{skill.name}</span>
                  <Badge tone="lilac">{SKILL_LEVEL_LABELS[skill.level]}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <section className="home-section" aria-labelledby="phase-later">
        <div className="home-section-head">
          <h2 id="phase-later">Later releases</h2>
        </div>
        <Card>
          <ul className="phase-list">
            <li>
              <span>Skill Paths and mentor review</span>
              <Badge tone="lilac">Planned after Phase 5</Badge>
            </li>
            <li>
              <span>Live audio and video rooms</span>
              <Badge tone="lilac">Planned after Phase 5</Badge>
            </li>
          </ul>
          <div className="row" style={{ marginTop: 14 }}>
            <Link href="/quests" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
              See the roadmap preview
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}

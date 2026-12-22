import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Link2, LockKeyhole } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import { getOwnProfile } from "@/modules/users/service";
import { SKILL_LEVEL_LABELS } from "@/modules/users/schema";
import { ProfileForm } from "@/app/(app)/(shell)/profile/ProfileForm";
import { EmptyState } from "@/components/states/EmptyState";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export const metadata: Metadata = {
  title: "Profile",
};

export default async function ProfilePage() {
  const session = await requireOnboardedSession();
  const profile = await getOwnProfile(session.userId);
  if (!profile) {
    return (
      <EmptyState
        title="Profile not found"
        description="Sign out and sign in again, or check your database connection."
        action={{ href: "/settings", label: "Go to settings" }}
      />
    );
  }

  const { user, interests, skills, availableSkills } = profile;
  const displayName = user.displayName ?? user.name ?? user.username ?? "Zonbify member";

  return (
    <div className="profile-layout">
      <div className="page-head row-between">
        <div>
          <h1>Your profile</h1>
          <p className="lead">This is how other members will see you. You decide what is public.</p>
        </div>
        <div className="row">
          {user.username ? (
            <Link
              href={`/u/${user.username}`}
              className={cn(buttonVariants({ variant: "default", size: "sm" }))}
            >
              View public profile
            </Link>
          ) : null}
          <Link href="/settings" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
            <LockKeyhole size={15} aria-hidden="true" />
            Privacy settings
          </Link>
          <ThemeToggle />
        </div>
      </div>

      <Card className="profile-card-wide">
        <div className="profile-hero">
          <Avatar src={user.image} name={displayName} size="lg" />
          <div className="profile-hero-text">
            <h2>{displayName}</h2>
            <p className="profile-username">@{user.username}</p>
            {user.bio ? (
              <p style={{ marginTop: 8 }}>{user.bio}</p>
            ) : (
              <p className="muted" style={{ marginTop: 8 }}>
                No bio yet. Add a line about what you care about.
              </p>
            )}
            <div className="profile-meta">
              <Badge tone="success">18+ confirmed</Badge>
              <Badge tone="lilac">{user.platformRole}</Badge>
              {user.cityLabel ? <Badge tone="sun">{user.cityLabel}</Badge> : null}
            </div>
          </div>
        </div>

        <div>
          <p className="profile-section-label">Interests</p>
          {interests.length > 0 ? (
            <ul className="chip-list" style={{ marginTop: 8 }}>
              {interests.map((interest) => (
                <li key={interest} className="chip chip-soft">
                  {interest}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted" style={{ marginTop: 8 }}>
              No interests yet.
            </p>
          )}
        </div>

        <div>
          <p className="profile-section-label">Skills</p>
          {skills.length > 0 ? (
            <ul className="skill-list" style={{ marginTop: 8 }}>
              {skills.map((skill) => (
                <li key={skill.name} className="skill-row">
                  <span>{skill.name}</span>
                  <Badge tone="lilac">{SKILL_LEVEL_LABELS[skill.level]}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted" style={{ marginTop: 8 }}>
              No skills yet.
            </p>
          )}
        </div>

        {user.links.length > 0 ? (
          <div>
            <p className="profile-section-label">Links</p>
            <ul className="link-list" style={{ marginTop: 8 }}>
              {user.links.map((link) => (
                <li key={link.url}>
                  <a href={link.url} target="_blank" rel="noopener noreferrer nofollow">
                    <Link2 size={15} aria-hidden="true" />
                    {link.label}
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      <Card className="form-card" style={{ maxWidth: "100%" }}>
        <div className="card-header">
          <h2 className="card-title">Edit profile</h2>
          <p className="card-desc">Changes are checked on the server before they are saved.</p>
        </div>
        <ProfileForm
          initialDisplayName={displayName}
          initialBio={user.bio ?? ""}
          initialCityLabel={user.cityLabel ?? ""}
          initialInterests={interests}
          initialSkills={skills}
          initialLinks={user.links}
          availableSkills={availableSkills}
        />
      </Card>
    </div>
  );
}

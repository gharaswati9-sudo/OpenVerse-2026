import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Link2, LockKeyhole } from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getAppSession } from "@/lib/session";
import { getPublicProfile } from "@/modules/users/service";
import { SKILL_LEVEL_LABELS } from "@/modules/users/schema";
import { ProfileSafetyActions } from "@/components/safety/ProfileSafetyActions";

interface PublicProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: PublicProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${decodeURIComponent(username)}` };
}

export default async function PublicProfilePage({ params }: PublicProfilePageProps) {
  const { username } = await params;
  const session = await getAppSession();
  const profile = await getPublicProfile(username, session?.userId ?? null);
  if (!profile) notFound();

  const hasAnyPublicDetail =
    Boolean(profile.bio) ||
    Boolean(profile.cityLabel) ||
    (profile.interests?.length ?? 0) > 0 ||
    (profile.skills?.length ?? 0) > 0 ||
    (profile.links?.length ?? 0) > 0;
  const hiddenCount = profile.hiddenFields.length;

  return (
    <div className="site-public">
      <PublicHeader signedIn={Boolean(session)} />
      <main id="main-content" className="public-main">
        <section className="public-section">
          <div className="wrap public-profile">
            <div className="row" style={{ marginBottom: 16 }}>
              <Link
                href={session ? "/home" : "/"}
                className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
              >
                {session ? "Back to app" : "Back to home"}
              </Link>
              {profile.isOwner ? (
                <Link
                  href="/profile"
                  className={cn(buttonVariants({ variant: "primary", size: "sm" }))}
                >
                  Edit my profile
                </Link>
              ) : null}
            </div>

            <Card>
              <div className="profile-hero">
                <Avatar src={profile.image} name={profile.displayName} size="lg" />
                <div className="profile-hero-text">
                  <h1>{profile.displayName}</h1>
                  <p className="profile-username">@{profile.username}</p>
                  {profile.bio ? <p style={{ marginTop: 8 }}>{profile.bio}</p> : null}
                  <div className="profile-meta">
                    {profile.cityLabel ? <Badge tone="sun">{profile.cityLabel}</Badge> : null}
                    <Badge tone="lilac">Zonbify member</Badge>
                    {profile.sharedZone ? (
                      <Link href={`/zones/${profile.sharedZone.slug}`}>
                        <Badge tone="brand">Shares Zone: {profile.sharedZone.name}</Badge>
                      </Link>
                    ) : null}
                  </div>
                  {session && !profile.isOwner ? (
                    <div style={{ marginTop: 12 }}>
                      <ProfileSafetyActions
                        userId={profile.userId}
                        displayName={profile.displayName}
                      />
                    </div>
                  ) : null}
                </div>
              </div>

              {profile.interests && profile.interests.length > 0 ? (
                <div>
                  <p className="profile-section-label">Interests</p>
                  <ul className="chip-list" style={{ marginTop: 8 }}>
                    {profile.interests.map((interest) => (
                      <li key={interest} className="chip chip-soft">
                        {interest}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {profile.skills && profile.skills.length > 0 ? (
                <div>
                  <p className="profile-section-label">Skills</p>
                  <ul className="skill-list" style={{ marginTop: 8 }}>
                    {profile.skills.map((skill) => (
                      <li key={skill.name} className="skill-row">
                        <span>{skill.name}</span>
                        <Badge tone="lilac">{SKILL_LEVEL_LABELS[skill.level]}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {profile.links && profile.links.length > 0 ? (
                <div>
                  <p className="profile-section-label">Links</p>
                  <ul className="link-list" style={{ marginTop: 8 }}>
                    {profile.links.map((link) => (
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

              {!hasAnyPublicDetail ? (
                <p className="muted">This member has not added public details yet.</p>
              ) : null}

              {hiddenCount > 0 ? (
                <p className="hidden-note">
                  <LockKeyhole size={16} aria-hidden="true" />
                  Some details on this profile are kept private or shared only with Zone members.
                </p>
              ) : null}
            </Card>
          </div>
        </section>
      </main>
      <footer className="public-footer">
        © 2026 Zonbify. Create your zone. Change your world.
      </footer>
    </div>
  );
}

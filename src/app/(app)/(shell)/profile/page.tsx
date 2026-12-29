import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/states/LoadingState";
import { dailyBests, listActiveGames } from "@/modules/games/service";
import { QUEST_COMPLETION_XP } from "@/modules/quests/policy";
import Link from "next/link";
import { MaterialIcon } from "@/components/layout/MaterialIcon";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import { getOwnProfile } from "@/modules/users/service";
import { getGrowthSummary } from "@/modules/quests/service";
import { formatUtcDateTime } from "@/lib/time";
import { SKILL_LEVEL_LABELS } from "@/modules/users/schema";
import { ProfileForm } from "@/app/(app)/(shell)/profile/ProfileForm";
import { EmptyState } from "@/components/states/EmptyState";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export const metadata: Metadata = {
  title: "Profile",
};

async function DailyScores({ userId }: { userId: string }) {
  const games = await listActiveGames();
  const bests = await dailyBests(userId, games);

  return (
    <section className="profile-panel" aria-label="Daily game scores">
      <h2>
        <MaterialIcon name="sports_esports" />
        Daily bests
      </h2>
      <p className="muted">Ranked scores reset at midnight UTC.</p>
      <ul className="profile-scores">
        {games.map((game) => {
          const result = bests.get(game.id);
          return (
            <li key={game.id}>
              <Link
                href={
                  result && result.best_score != null
                    ? "/games/events/" + result.id + "#standings"
                    : "/games/" + game.slug
                }
              >
                <span>{game.name}</span>
                <strong>{result?.best_score ?? "Play"}</strong>
                <MaterialIcon name="chevron_right" size={17} />
              </Link>
            </li>
          );
        })}
      </ul>
      {!games.length && <p>No ranked games available today.</p>}
    </section>
  );
}

export default async function ProfilePage() {
  const session = await requireOnboardedSession();
  const [profile, growth] = await Promise.all([
    getOwnProfile(session.userId),
    getGrowthSummary(session.userId),
  ]);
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
    <div className="profile-layout member-profile">
      <div className="page-head row-between">
        <div>
          <h1>Your profile</h1>
        </div>
        <div className="row">
          {user.username ? (
            <Link
              href={`/u/${user.username}`}
              className={cn(buttonVariants({ variant: "default", size: "sm" }))}
            >
              Public profile
            </Link>
          ) : null}
          <Link href="/settings" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
            <MaterialIcon name="settings" size={16} />
            Privacy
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
            {user.bio && <p className="profile-bio">{user.bio}</p>}
            <div className="profile-meta">
              <Badge tone="success">18+ confirmed</Badge>
              <Badge tone="lilac">{user.platformRole}</Badge>
              {user.cityLabel ? <Badge tone="sun">{user.cityLabel}</Badge> : null}
            </div>
          </div>
          <a href="#rewards" className="profile-xp">
            <MaterialIcon name="flag" size={22} />
            <strong>{growth.xpTotal.toLocaleString("en-IN")}</strong>
            <span>Quest XP</span>
          </a>
        </div>
        <details className="profile-editor">
          <summary>Edit profile</summary>
          <ProfileForm
            initialDisplayName={displayName}
            initialBio={user.bio ?? ""}
            initialCityLabel={user.cityLabel ?? ""}
            initialInterests={interests}
            initialSkills={skills}
            initialLinks={user.links}
            availableSkills={availableSkills}
          />
        </details>
      </Card>
      <div className="profile-progress">
        <section id="rewards" className="profile-panel" aria-labelledby="reward-title">
          <h2 id="reward-title">
            <MaterialIcon name="shield" />
            Badges
          </h2>
          <p className="muted">Your most recent quest and community awards.</p>
          {growth.badges.length ? (
            <ul className="growth-list" aria-label="Recent badges">
              {growth.badges.map((badge) => (
                <li key={`${badge.key}-${badge.awardedAt}`}>
                  <Badge tone="sun">{badge.name}</Badge> {badge.description}
                  <div className="field-hint">{formatUtcDateTime(badge.awardedAt)}</div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="profile-next">
              <MaterialIcon name="lock" size={19} />
              <div>
                <strong>Quest finisher</strong>
                <p>
                  Submit your work to a quest. If approved, you earn this badge and{" "}
                  {QUEST_COMPLETION_XP} XP when results are finalized.
                </p>
              </div>
            </div>
          )}
          <Link className="text-link" href="/quests?view=quests">
            Browse quests
          </Link>
        </section>
        <Suspense fallback={<LoadingState variant="feed" label="Loading scores" />}>
          <DailyScores userId={session.userId} />
        </Suspense>
      </div>
      <Card className="profile-about">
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
                    {link.label}
                    <MaterialIcon name="chevron_right" size={16} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      <details className="profile-panel profile-history">
        <summary>XP history and portfolio</summary>
        <div className="growth-grid">
          {growth.xp.length === 0 ? (
            <p className="muted">Your quest rewards will appear here.</p>
          ) : (
            <>
              <p className="profile-section-label">XP history</p>
              <ul className="growth-list" aria-label="XP history">
                {growth.xp.map((entry) => (
                  <li key={entry.id}>
                    {entry.amount > 0 ? "+" : ""}
                    {entry.amount} XP · {entry.reason} · {formatUtcDateTime(entry.createdAt)}
                  </li>
                ))}
              </ul>
            </>
          )}

          {growth.portfolio.length > 0 ? (
            <>
              <p className="profile-section-label">Portfolio</p>
              <ul className="growth-list" aria-label="Portfolio entries">
                {growth.portfolio.map((entry) => (
                  <li key={entry.id}>
                    {entry.title} · {entry.individualContribution}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </details>
    </div>
  );
}

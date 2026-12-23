import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Compass, Gamepad2, Settings, Target, UserRound, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { FeedList } from "@/components/communication/FeedList";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import * as communicationService from "@/modules/communication/service";
import { getOwnProfile } from "@/modules/users/service";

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
  const [feed, unread] = await Promise.all([
    communicationService.listFeed(session.userId, { limit: 20 }).catch(() => null),
    communicationService
      .listNotifications(session.userId, { filter: "unread", limit: 1 })
      .catch(() => null),
  ]);
  const unreadCount = unread?.unreadCount ?? 0;

  return (
    <div className="comm-home">
      <section className="comm-home-hero">
        <div className="comm-home-hero-text">
          <Badge tone="pink">Your feed</Badge>
          <h1>Welcome back, {displayName.split(" ")[0]}</h1>
          <p className="lead">
            Announcements, activities, quests and milestones from your Zones, all in one place.
          </p>
          <div className="row">
            <Link href="/zones" className={cn(buttonVariants({ variant: "primary" }))}>
              <Compass size={17} aria-hidden="true" />
              Explore Zones
            </Link>
            <Link href="/inbox" className={cn(buttonVariants({ variant: "default" }))}>
              <Bell size={17} aria-hidden="true" />
              Inbox
              {unreadCount > 0 ? <Badge tone="sun">{unreadCount} unread</Badge> : null}
            </Link>
          </div>
        </div>
      </section>

      <div className="comm-home-grid">
        <section className="comm-home-feed" aria-labelledby="activity-feed">
          <div className="home-section-head">
            <h2 id="activity-feed">Activity feed</h2>
            <Link href="/zones" className="link-plain">
              Browse Zones
            </Link>
          </div>
          {feed ? (
            <FeedList initialItems={feed.items} initialCursor={feed.nextCursor} />
          ) : (
            <ErrorState
              title="The feed is taking a break"
              description="We could not load your activity feed right now. Refresh the page to try again."
              showRetry={false}
            />
          )}
        </section>

        <aside className="comm-home-aside" aria-label="Profile and shortcuts">
          <Card>
            <Badge tone="lilac">Your profile</Badge>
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
            <Link href="/profile" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
              <UserRound size={15} aria-hidden="true" />
              Edit profile
            </Link>
          </Card>

          <Card>
            <h2 className="card-title">Quick links</h2>
            <nav aria-label="Quick links">
              <ul className="comm-quick-links">
                <li>
                  <Link href="/zones" className="comm-quick-link">
                    <Users size={17} aria-hidden="true" />
                    <span>
                      <strong>Zones</strong>
                      <small>Communities and discussions</small>
                    </span>
                  </Link>
                </li>
                <li>
                  <Link href="/quests" className="comm-quick-link">
                    <Target size={17} aria-hidden="true" />
                    <span>
                      <strong>Quests</strong>
                      <small>Teams, evidence and XP</small>
                    </span>
                  </Link>
                </li>
                <li>
                  <Link href="/games" className="comm-quick-link">
                    <Gamepad2 size={17} aria-hidden="true" />
                    <span>
                      <strong>Games</strong>
                      <small>Low-pressure community play</small>
                    </span>
                  </Link>
                </li>
                <li>
                  <Link href="/inbox" className="comm-quick-link">
                    <Bell size={17} aria-hidden="true" />
                    <span>
                      <strong>Inbox</strong>
                      <small>Notifications and preferences</small>
                    </span>
                  </Link>
                </li>
                <li>
                  <Link href="/settings" className="comm-quick-link">
                    <Settings size={17} aria-hidden="true" />
                    <span>
                      <strong>Privacy and settings</strong>
                      <small>Control what you share</small>
                    </span>
                  </Link>
                </li>
              </ul>
            </nav>
          </Card>
        </aside>
      </div>
    </div>
  );
}

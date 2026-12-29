import { MaterialIcon } from "@/components/layout/MaterialIcon";
import { getAppSession } from "@/lib/session";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STEPS = [
  { title: "Find a Zone", text: "Search by interest or city. Join a club or create your own." },
  {
    title: "Play a round",
    text: "Pick a live event and check the rules and attempt limit before you start.",
  },
  { title: "Settle the score", text: "Compare verified scores and pick a game for the rematch." },
];

export default async function MarketingPage() {
  const signedIn = Boolean(await getAppSession());
  return (
    <div className="site-public">
      <PublicHeader signedIn={signedIn} />
      <main id="main-content" className="public-main">
        <section className="public-section marketing-hero" aria-labelledby="hero-title">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <h1
                id="hero-title"
                className="sticker-title"
                aria-label="Create your zone. Change your world."
              >
                <span className="stick stick-coral" aria-hidden="true">
                  Create your zone.
                </span>
                <span className="stick stick-ink" aria-hidden="true">
                  Change your world.
                </span>
              </h1>
              <p className="lead">
                Play for a daily high score or host a game night. Find a Zone nearby and see how
                your club stacks up.
              </p>
              <div className="row hero-actions">
                <Link
                  href={signedIn ? "/games" : "/signin"}
                  className={cn(buttonVariants({ variant: "primary", size: "lg" }))}
                >
                  {signedIn ? "Play games" : "Join the pilot"}
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link
                  href={signedIn ? "/radar" : "#how"}
                  className={cn(buttonVariants({ variant: "default", size: "lg" }))}
                >
                  {signedIn ? "Find Zones" : "See how it works"}
                </Link>
              </div>
              <p className="hero-note">Free to join · 18+ pilot · Location is always optional</p>
            </div>
            <div className="hero-grid-side">
              <div className="hero-mascot">
                <Image
                  src="/brand/mascot/zonbify-crew-800.png"
                  alt="The Zonbify crew: friendly zombie pals ready to build together"
                  width={360}
                  height={360}
                  priority
                />
                <span className="hero-mascot-caption">Find your crew</span>
              </div>
            </div>
          </div>
        </section>

        <div className="marquee-strip" aria-hidden="true">
          <div className="marquee-inner">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="marquee-group" key={index}>
                <span>Discover your Zone</span>
                <span>Create a Zone</span>
                <span>Host a game</span>
                <span>Play a round</span>
                <span>Check the standings</span>
              </div>
            ))}
          </div>
        </div>

        <section id="how" className="public-section" aria-labelledby="how-title">
          <div className="wrap">
            <h2 id="how-title">Your first game night</h2>
            <ol className="section-steps">
              {STEPS.map((step) => (
                <li key={step.title}>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="games" className="public-section" aria-labelledby="games-title">
          <div className="wrap hero">
            <div>
              <h2 id="games-title">Run a game night on your own time</h2>
              <p className="lead">
                Zone organizers choose a game, set a start and end time and decide how many tries
                each player gets. Members play when it suits them.
              </p>
              <Link
                href={signedIn ? "/games" : "/signin"}
                className={cn(buttonVariants({ variant: "default" }))}
              >
                {signedIn ? "Play games" : "Sign in to play"}
              </Link>
            </div>
            <Card className="planned-card">
              <div className="planned-icon" aria-hidden="true">
                <MaterialIcon name="sports_esports" size={24} />
              </div>
              <Badge tone="sun">Example event</Badge>
              <h3>Friday Memory Match</h3>
              <p>
                Three tries each. Match the pairs before Sunday evening and compare scores with your
                club.
              </p>
            </Card>
          </div>
        </section>

        <section
          id="safety"
          className="public-section marketing-section-alt"
          aria-labelledby="safety-title"
        >
          <div className="wrap">
            <h2 id="safety-title">Safety and privacy come first</h2>
            <p className="lead">
              Designed to help you meet people without giving away more than you want to.
            </p>
            <div className="grid">
              <Card>
                <div className="planned-icon" aria-hidden="true">
                  <MaterialIcon name="map" size={24} />
                </div>
                <h3>Approximate location</h3>
                <p>
                  Your precise location is never public by default. There are no live user maps.
                </p>
              </Card>
              <Card>
                <div className="planned-icon" aria-hidden="true">
                  <MaterialIcon name="lock" size={24} />
                </div>
                <h3>You choose visibility</h3>
                <p>Choose which profile details to share in privacy settings.</p>
              </Card>
              <Card>
                <div className="planned-icon" aria-hidden="true">
                  <MaterialIcon name="shield" size={24} />
                </div>
                <h3>Report, block, mute</h3>
                <p>Moderators get a review queue, and people make the safety decisions.</p>
              </Card>
              <Card>
                <div className="planned-icon" aria-hidden="true">
                  <MaterialIcon name="flag" size={24} />
                </div>
                <h3>Verified scores</h3>
                <p>The server checks each submitted run before it counts toward the standings.</p>
              </Card>
            </div>
            <div className="faq safety-faq" id="faq">
              <h2>Frequently asked questions</h2>
              <details>
                <summary>Is my exact location shown?</summary>
                <p>
                  No. Precise location is never public by default, and profiles never store
                  coordinates.
                </p>
              </details>
              <details>
                <summary>Is it free to join a Zone?</summary>
                <p>Yes. Basic Zones, ordinary quests and quest games are free.</p>
              </details>
              <details>
                <summary>Do I need to be an expert?</summary>
                <p>No. Read the game rules and check the attempt limit before you play.</p>
              </details>
              <details>
                <summary>Can I play without joining a Zone?</summary>
                <p>Yes. Choose Games for unlimited practice or daily ranked play.</p>
              </details>
              <details>
                <summary>How does the daily leaderboard work?</summary>
                <p>
                  Each game gives you 20 ranked attempts per day. Starting a round uses one attempt.
                  Submit a completed round to record your best verified score. Rankings reset at
                  midnight UTC.
                </p>
              </details>
              <details>
                <summary>Can I return to an unfinished game?</summary>
                <p>
                  Open the same ranked event on the same browser before its timer runs out. Keep
                  site storage enabled so your moves can be restored.
                </p>
              </details>
              <details>
                <summary>Who can host a game night?</summary>
                <p>
                  Zone owners and leaders can choose a game, schedule the event and set an attempt
                  limit. Members play individually during that window.
                </p>
              </details>
              <details>
                <summary>Can I keep my club private?</summary>
                <p>
                  Choose a private Zone for invited members. An unlisted Zone stays out of discovery
                  but anyone with its link can open it.
                </p>
              </details>
              <details>
                <summary>Do I need to share my location?</summary>
                <p>No. Search by city or browse the directory by name and interest.</p>
              </details>
            </div>
          </div>
        </section>

        <section id="join" className="public-section" aria-labelledby="join-title">
          <div className="wrap">
            <div className="join-panel">
              <div>
                <h2 id="join-title">Start a club</h2>
                <p>Run a club? Start a Zone, share an invite and host your first challenge.</p>
              </div>
              <Link
                href={signedIn ? "/zones/new" : "/signin"}
                className={cn(buttonVariants({ variant: "accent", size: "lg" }))}
              >
                {signedIn ? "Create a Zone" : "Get started"}
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="public-footer legal-footer">
        <div className="logo-sticker">
          <Image
            src="/brand/logo/zonbify-logo-600w.png"
            alt="Zonbify — Create your zone. Change your world."
            width={300}
            height={117}
          />
        </div>
        <nav className="legal-footer-links" aria-label="Legal and safety policies">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/guidelines">Guidelines</Link>
          <Link href="/safety">Safety</Link>
          <Link href="/reporting">Reporting</Link>
          <Link href="/retention">Retention</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <p>&copy; 2026 Zonbify. Create your zone. Change your world.</p>
      </footer>
    </div>
  );
}

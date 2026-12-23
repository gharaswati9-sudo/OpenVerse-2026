import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const BURST_PATH =
  "M376 100Q420 122 363 134Q386 162 324 162Q324 193 267 181Q244 210 200 188Q156 210 133 181Q76 193 76 162Q14 162 37 134Q-20 122 24 100Q-20 78 37 66Q14 38 76 38Q76 7 133 19Q156 -10 200 12Q244 -10 267 19Q324 7 324 38Q386 38 363 66Q420 78 376 100Z";
const BURST_PATH_ALT =
  "M395 100Q318 114 376 143Q295 138 322 177Q252 155 243 196Q200 161 157 196Q148 155 78 177Q105 138 24 143Q82 114 5 100Q82 86 24 57Q105 62 78 23Q148 45 157 4Q200 39 243 4Q252 45 322 23Q295 62 376 57Q318 86 395 100Z";

const STEPS = [
  { title: "Discover", text: "Find Zones near you or around the world." },
  { title: "Belong", text: "Join a community with clear roles and rules." },
  { title: "Learn", text: "Follow Skill Paths and get peer help." },
  { title: "Team up", text: "Meet collaborators at any skill level." },
  { title: "Take a quest", text: "Turn a real problem into a project." },
  { title: "Show proof", text: "Add reviewed work to your portfolio." },
];

const PREVIEWS = [
  {
    kind: "Zone",
    tone: "pink" as const,
    phase: "Phase 2",
    title: "Campus Makers",
    text: "Build small hardware and software projects together, with roles and rules everyone can see.",
  },
  {
    kind: "Activity",
    tone: "sun" as const,
    phase: "Phase 2",
    title: "Saturday study sprint",
    text: "Two focused hours with a shared goal list and an approximate meeting area.",
  },
  {
    kind: "Quest",
    tone: "coral" as const,
    phase: "Phase 3",
    title: "Map the broken streetlights",
    text: "Record, verify and report problem spots safely, then show what changed.",
  },
];

const RELEASES = [
  {
    tag: "Release 0 · live now",
    title: "Foundation",
    text: "Google sign-in, onboarding, profiles, interests, skills and per-field privacy.",
    current: true,
  },
  {
    tag: "Release 1 · planned",
    title: "Core pilot",
    text: "Zones, Radar, activities, quests, teams, voting, XP, moderation and quest games.",
    current: false,
  },
  {
    tag: "Release 2 · planned",
    title: "Learn and collaborate",
    text: "Skill Paths, mentor reviews, live chat and optional audio and video.",
    current: false,
  },
];

export default function MarketingPage() {
  return (
    <div className="site-public">
      <PublicHeader />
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
                  <svg viewBox="-30 -20 460 240" preserveAspectRatio="none">
                    <path d={BURST_PATH} />
                  </svg>
                  Create your zone.
                </span>
                <span className="stick stick-ink" aria-hidden="true">
                  <svg viewBox="-30 -20 460 240" preserveAspectRatio="none">
                    <path d={BURST_PATH_ALT} />
                  </svg>
                  Change your world.
                </span>
              </h1>
              <p className="lead">
                Find people and places where your interests matter. Learn something useful, do it
                together, and show what you achieved.
              </p>
              <div className="row hero-actions">
                <Link
                  href="/signin"
                  className={cn(buttonVariants({ variant: "primary", size: "lg" }))}
                >
                  Join the pilot
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link
                  href="#how"
                  className={cn(buttonVariants({ variant: "default", size: "lg" }))}
                >
                  See how it works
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
                <span>Learn something useful</span>
                <span>Team up</span>
                <span>Take a quest</span>
                <span>Show your proof</span>
              </div>
            ))}
          </div>
        </div>

        <section id="how" className="public-section" aria-labelledby="how-title">
          <div className="wrap">
            <h2 id="how-title">From nearby to real results</h2>
            <p className="lead">Each step leads to the next, so joining turns into doing.</p>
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

        <section
          id="explore"
          className="public-section marketing-section-alt"
          aria-labelledby="explore-title"
        >
          <div className="wrap">
            <h2 id="explore-title">Explore what a Zone will hold</h2>
            <p className="lead">
              A preview of the experience. These are examples, not live listings. Zones and
              activities arrive in Phase 2; quests in Phase 3.
            </p>
            <div className="grid">
              {PREVIEWS.map((item) => (
                <Card key={item.title} className="preview-card hover-tilt">
                  <Badge tone={item.tone}>{item.kind}</Badge>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                  <Badge tone="lilac">Planned in {item.phase}</Badge>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section id="games" className="public-section" aria-labelledby="games-title">
          <div className="wrap hero">
            <div>
              <h2 id="games-title">Play and learn with quest games</h2>
              <p className="lead">
                Take on short skill-building quest games with clear rules, friendly competition and
                a focus on learning together. Camera and microphone are never required.
              </p>
              <Link href="/signin" className={cn(buttonVariants({ variant: "default" }))}>
                Explore quest games
              </Link>
            </div>
            <Card className="planned-card">
              <div className="planned-icon" aria-hidden="true">
                🎮
              </div>
              <Badge tone="sun">Pilot feature</Badge>
              <h3>Quest games</h3>
              <p>
                Play solo or with a team to practise skills from your Zones and quests. There is no
                camera or microphone requirement, ever.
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
                  📍
                </div>
                <h3>Approximate location</h3>
                <p>
                  Your precise location is never public by default. There are no live user maps.
                </p>
              </Card>
              <Card>
                <div className="planned-icon" aria-hidden="true">
                  🔒
                </div>
                <h3>You choose visibility</h3>
                <p>Every profile field has its own visibility. Being discoverable is opt-in.</p>
              </Card>
              <Card>
                <div className="planned-icon" aria-hidden="true">
                  🛡️
                </div>
                <h3>Report, block, mute</h3>
                <p>Moderators get a review queue, and people make the safety decisions.</p>
              </Card>
              <Card>
                <div className="planned-icon" aria-hidden="true">
                  🏅
                </div>
                <h3>Proof over popularity</h3>
                <p>Skill badges need evidence or meaningful peer or mentor review.</p>
              </Card>
            </div>
            <div className="faq safety-faq">
              <details>
                <summary>Is my exact location shown?</summary>
                <p>
                  No. Precise location is never public by default, and profiles never store
                  coordinates.
                </p>
              </details>
              <details>
                <summary>Is it free to join a Zone?</summary>
                <p>Yes. Basic Zones, ordinary quests and quest games will be free.</p>
              </details>
              <details>
                <summary>Do I need to be an expert?</summary>
                <p>No. Skill levels from learning to advanced help beginners join safely.</p>
              </details>
              <details>
                <summary>What works today?</summary>
                <p>
                  Phase 1: Google sign-in, onboarding, your profile, interests, skills and privacy
                  settings.
                </p>
              </details>
            </div>
          </div>
        </section>

        <section id="plans" className="public-section" aria-labelledby="plans-title">
          <div className="wrap">
            <h2 id="plans-title">Free to take part</h2>
            <p className="lead">
              Revenue will come from optional tools for organisations, never from a competitive
              advantage.
            </p>
            <div className="grid">
              <Card className="plans-card">
                <Badge tone="sun">Free</Badge>
                <h3>Community</h3>
                <ul>
                  <li>Create and join basic Zones</li>
                  <li>Join ordinary quests and activities</li>
                  <li>Play quest games</li>
                  <li>Earn XP and badges</li>
                </ul>
              </Card>
              <Card className="plans-card">
                <Badge tone="pink">Later</Badge>
                <h3>Zone Pro</h3>
                <p>For clubs, colleges, makerspaces and NGOs.</p>
                <ul>
                  <li>Advanced admin tools</li>
                  <li>Analytics</li>
                  <li>Branded Zone pages</li>
                </ul>
              </Card>
              <Card className="plans-card">
                <Badge tone="lilac">Later</Badge>
                <h3>Organisation</h3>
                <p>For institutions and companies.</p>
                <ul>
                  <li>Managed private Zones</li>
                  <li>Reporting dashboards</li>
                  <li>Single sign-on later</li>
                </ul>
              </Card>
            </div>
          </div>
        </section>

        <section
          id="roadmap"
          className="public-section marketing-section-alt"
          aria-labelledby="roadmap-title"
        >
          <div className="wrap">
            <h2 id="roadmap-title">Roadmap</h2>
            <p className="lead">We start small, with a pilot in one city.</p>
            <div className="grid">
              {RELEASES.map((release) => (
                <Card
                  key={release.title}
                  className={release.current ? "roadmap-card roadmap-current" : "roadmap-card"}
                >
                  <Badge tone={release.current ? "success" : "pink"}>{release.tag}</Badge>
                  <h3>{release.title}</h3>
                  <p>{release.text}</p>
                  {release.current ? (
                    <p className="field-success">
                      <Check size={15} aria-hidden="true" /> Available in Phase 1
                    </p>
                  ) : null}
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section id="join" className="public-section" aria-labelledby="join-title">
          <div className="wrap">
            <div className="join-panel">
              <div>
                <h2 id="join-title">Join the pilot</h2>
                <p>
                  For campus communities, makers and local interest groups. Create your profile now
                  and be ready when Zones open in Phase 2.
                </p>
              </div>
              <Link
                href="/signin"
                className={cn(buttonVariants({ variant: "accent", size: "lg" }))}
              >
                Continue with Google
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
        <p>© 2026 Zonbify. Create your zone. Change your world.</p>
      </footer>
    </div>
  );
}

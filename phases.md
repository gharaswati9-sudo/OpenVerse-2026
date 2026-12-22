# Build plan

Phases 1–4 build the pilot (SRS Releases 0–1). Phase 5 verifies and adjusts. Every phase has 4 build steps and a step 5 gate.
Tick `[x]` only when verified. No outside users before Phase 5 passes.

---

## Phase 1 — Foundation

**1.1 Scaffold**

- [x] Next.js app around the existing `package.json` (do not overwrite kit files); strict TS, shadcn/ui-style primitives (Tailwind replaced by vanilla CSS per `docs/DECISIONS.md`)
- [x] Configs: eslint, prettier, vitest, playwright, commitlint, husky + lint-staged; CI (lint, typecheck, test, build)
- [x] `src/lib/env`: Zod validation, fail fast

**1.2 Database**

- [ ] Neon dev + test databases; pooled URL for app, direct URL for migrations
- [ ] Migrations: identity tables, `audit_logs`, `job_outbox`, `rate_limits`; seed script (SQL files written and mirrored; live Neon run pending owner)
- [x] Confirm PostGIS; record result in DECISIONS (pure PostgreSQL for now, no PostGIS)

**1.3 Auth and onboarding** (FR-AUTH-01–04, 06, 07)

- [ ] Google sign-in, secure sessions, unique username, 18+ confirmation (built; live Google/Neon check pending owner)
- [x] `src/lib/permissions` policy layer with unit tests; rate limiter

**1.4 Shell and profile** (FR-PROF-01–03, 05)

- [x] Design tokens, desktop side nav, mobile bottom nav, state components (loading/empty/error/denied/offline)
- [x] Profile, interests, skills, per-field privacy; public marketing page

**1.5 Gate**

- [ ] A new user signs in and onboards on mobile and desktop; keyboard-only works; CI green; preview deploy works
- [ ] Your review notes applied

---

## Phase 2 — Zones and discovery

**2.1 Zones** (FR-ZONE-01–08)

- [ ] Create, join, leave, mute; visibility and join policy; invites
- [ ] Roles per Zone; ownership transfer and archive

**2.2 Safety basics** (FR-SAFE-01–03)

- [ ] Report and block on profiles and Zones (needed before anything social or offline)
- [ ] Signed Cloudinary uploads with type/size limits and EXIF stripping

**2.3 Zone Radar** (FR-GEO-01–10)

- [ ] Manual city first; optional one-shot geolocation; coarse storage only
- [ ] Map + equal list view, filters, bounded and indexed queries, distance bands

**2.4 Activities** (FR-ACT-01–06)

- [ ] Create, RSVP, capacity (transaction-safe), cancel, manual attendance
- [ ] Venue visibility rules; safety notes

**2.5 Gate**

- [ ] Private Zone and private venue leak tests pass; location never exact in any response
- [ ] Acceptance criteria 2, 3 pass; review notes applied

---

## Phase 3 — The quest loop

**3.1 Problem board** (FR-PROB-01–05)

- [ ] Submit, comment, support, status with reason; convert to quest

**3.2 Quests and teams** (FR-QUEST-01–03, 05–09, 12; FR-TEAM-01–07)

- [ ] One-time quests, lifecycle state machine, locked rules + versioned amendments
- [ ] Manual teams, join requests, contributions

**3.3 Submissions and voting** (FR-SUB-01–07, 10)

- [ ] Draft → submitted → review states with audit
- [ ] One vote per voter per quest instance, no self-vote, hidden totals

**3.4 Results and growth** (FR-SUB-08, 09; FR-GROW-01–08)

- [ ] Finalization transaction (SRS 9.2), safe to retry
- [ ] XP ledger, badges, portfolio, Zone leaderboard

**3.5 Gate**

- [ ] E2E: problem → quest → team → submit → review → vote → result → XP
- [ ] Running finalization twice awards nothing twice (criteria 4–8); review notes applied

---

## Phase 4 — Trust, communication, focus rooms

**4.1 Moderation and admin** (FR-SAFE-04–12; FR-ADMIN-01–05)

- [ ] Report queue, sanctions, appeals, append-only audit, admin role checks
- [ ] Quest safety review and prohibited-activity rules

**4.2 Communication** (FR-COMM-01, 03–07)

- [ ] Feed, Zone comments, persisted notifications, preferences, outbox email

**4.3 Focus rooms** (FR-ROOM-01–03, 05, 06, 09)

- [ ] Timer, goals, participants; polling or SSE; no camera or mic

**4.4 Rights and legal** (FR-AUTH-05)

- [ ] Data export, account deletion, location reset
- [ ] Terms, privacy, community guidelines, safety policy, contact route

**4.5 Gate**

- [ ] Acceptance criteria 9, 10 pass; review notes applied

---

## Phase 5 — Verification, launch and changes

**5.1 Test sweep** (SRS 17.1)

- [ ] Unit, integration, E2E, security (IDOR, escalation, CSRF, XSS, SQLi, upload spoofing, location inference)

**5.2 Quality**

- [ ] WCAG 2.2 AA on main flows; LCP ≤ 2.5s; read p95 < 500ms; narrow screen and slow network

**5.3 Operations** (SRS 18)

- [ ] Separate prod secrets, backup **and restore test**, monitoring, quota alerts, rollback plan, incident runbook

**5.4 Pilot**

- [ ] Seed 3–5 Zones with real leaders; invite 30–50 people; name a moderation owner; track weekly active contributors

**5.5 Gate and changes**

- [ ] All 13 acceptance criteria (SRS 17.2) and launch gate (SRS 18.5) pass
- [ ] Pilot feedback triaged: fix now / backlog / reject

---

## Backlog (after the pilot)

**Release 2:** Skill Paths and mentor review (FR-LEARN), realtime chat/presence, study/build rooms, LiveKit A/V behind a flag, reminders, waitlists, recurring quests.
**Release 3:** cross-Zone quests, Impact Chains, team recommendations, AI co-pilot with human approval, Zone Pro, sponsor quests.

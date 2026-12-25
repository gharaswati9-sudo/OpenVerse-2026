# LOG.md — shared task and handoff log

## 2026-12-23 — Code quality and modularization (branch `code-quality-improve`)

- [x] Modularize oversized moderation, games, quests and admin configuration files with facade exports; preserve behavior, APIs, database schema, authorization and styling; verify and commit once.

## 2026-12-23 — Phase 4 re-scoped: focus rooms replaced by quest games

- Owner decision: focus rooms are dropped from the pilot. Phase 4.3 is now **Quest games**: platform admins curate small single-player games (2048, tic-tac-toe, sliding puzzle, memory match) and community admins/leaders create time-bound game events for their Zones. Server-verified scores, non-cash recognition, no realtime multiplayer/chat/presence/live media.
- Updated `PHASES.md` Phase 4 (goal, preconditions, 4.3, gate criteria, cross-phase modules/routes), related Phase 5/6/backlog references, and expanded abbreviations in `PHASES.md` to full terms (no acronyms except file paths, requirement codes and environment variable names).
- Updated relevant docs: `docs/SRS.md` (§6.11 now FR-GAME-01–10; acceptance criterion 9; data, API, stack, release and risk sections), `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/DATA_AND_API.md`, `docs/get_env.md`, `DESIGN.md`. `FEATURE_LIVE_ROOMS` is marked legacy and stays false.
- Not done (docs-only pass): app code still has the `/rooms` placeholder route, `/rooms` in `AppNav`, focus-room marketing copy in `src/app/page.tsx` and home placeholder text; remove/replace these while building Phase 4. No build or tests were run.
- Next action: start Phase 4.1 moderation and admin (or owner-approved commit chain for Phase 3 first).

## 2026-12-23 — Phase 3 build finish + testing policy change

- Phase 3 build items added: problem attachments (`problem_attachment` purpose + `problem_assets` table, migration 0007), submission evidence uploads (`submission_evidence` purpose to `submission_assets`), per-user browser-timezone deadline display (`LocalDateTime`), per-quest voting modes (community / judge-only / hybrid with deterministic ranking), admin result adjustment UI with audit history, finalization rollback/concurrency checks.
- Focused integration checks for Phase 3 (7/7) and focused unit tests (31/31) passed before the owner changed policy. Full `testlint --e2e` re-run was interrupted and not completed.
- Owner decision: remove per-step test requirements from all phases; put all automated tests in **Phase 6 — Testing**. Build phases focus on implementation and manual checks. `PHASES.md` updated accordingly; Phase 3 build boxes ticked, owner visual review still open.
- Next action: continue Phase 4 build (or run commits for Phase 3 if owner approves).

Rules for every agent/model/provider:

- `[ ]` todo · `[*]` in progress · `[x]` done.
- Mark `[*]` before starting, `[x]` only after verified. Keep one `[*]` at a time.
- If interrupted, write the exact next action under the `[*]` task and in Session notes.
- Read this file first every session and continue from the current `[*]` or the first `[ ]`.
- Also update `PROGRESS.md` and tick `PHASES.md`.

## Current focus

- Phase: 5 — Launch readiness and pilot (in progress)
- Current task: Phase 5 implementation/documentation slice complete (observability, health check, private response caching, operations runbook, smoke check); owner-only manual, external-account, backup, pilot and gate checks remain open. Next action: owner performs section 8 of `docs/OPERATIONS.md` and records evidence here.

## Phase 1 — Foundation

### 1.1 Scaffold

- [x] Next.js app around existing `package.json`, strict TS, vanilla CSS + shadcn-style UI primitives (Tailwind removed per DECISIONS)
- [x] Configs: eslint, prettier, vitest, playwright, commitlint, husky + lint-staged, CI
- [x] `src/lib/env`: Zod validation, fail fast
- [x] `LOG.md`, `docs/get_env.md`, updated `AGENTS.md` / `DECISIONS.md`

### 1.2 Database

- [x] `db/schema.db`, `db/indexes.db`, `db/seed.db` (pure PostgreSQL for Neon) + mirrored migrations
- [x] Seed: interests/skills reference rows + notes (verified live in Neon: 11 tables, 12 indexes, 20 skills)
- [x] PostGIS confirmed/recorded in DECISIONS (pure PostgreSQL for now, no extension)

### 1.3 Auth and onboarding (FR-AUTH-01–04, 06, 07)

- [x] Google sign-in via Auth.js (database sessions, real provider, no mock), secure cookies (verified on owner env: Google account + session present)
- [x] Onboarding: display name, unique username, 18+ confirmation, interests, optional skills/city (verified desktop + mobile, keyboard-only, temp DB users cleaned up)
- [x] `src/lib/permissions` policy layer with unit tests; Postgres rate limiter

### 1.4 Shell and profile (FR-PROF-01–03, 05)

- [x] Design tokens and split CSS under `styles/css/`, imported in `globals.css`
- [x] Desktop side nav, mobile bottom nav, top bar, state components (loading with centered Diamond pixel overlay, empty, error, denied, offline)
- [x] Marketing page, profile, public profile, privacy settings, settings, Phase 2+ placeholder cards
- [x] Planned cards for later-phase routes

### 1.5 Gate

- [x] Owner review notes applied: theme toggle moved to profile header, ThemeScript console warning fixed, Diamond loading overlay visible, desktop/mobile onboarding + keyboard-only verified with temporary Neon users (cleaned up)
- [x] E2E suite passes (10/10, Chromium desktop + mobile); `node scripts/testlint.js --e2e` passes (lint, typecheck, 47 unit tests, build, E2E); sign-in/profile/home console error-free
- [x] Live Google sign-in + Neon run on owner's env (owner manual + DB verified: 1 Google account, 1 session, 1 onboarded user)
- [ ] Preview deploy + remote CI run - cannot be independently verified locally: no Vercel project/token; branch is not pushed yet; CI runs on push to `v1`. Owner ticked the combined gate line in `PHASES.md`; confirm after push/deploy.

## Phase 2 — Zones and discovery (branch `feat/phase-2`)

### 2.1 Zones (FR-ZONE-01–08)

- [x] Visibility (public/unlisted/private) and join policy (open/request/invite-only) enforced server-side on every read/write; create, join, leave, mute, report
- [x] Zone fields, unique slugs (reserved names prefixed `zone-`), rules, cover asset, approximate area, member permissions, anti-spam rate limits
- [x] Scoped roles (owner/leader/moderator/member); owner appoints/removes leaders & moderators, audited role changes and member permissions
- [x] Invites and join requests: single-use hashed tokens, expiry, revoke/decline/cancel, rate limits; clients never choose roles
- [x] Ownership transfer, archive/restore, soft delete with explicit confirmation, blocked while published upcoming activities exist, audited
- [x] Real `/zones` directory, create, Zone detail, manage and invite pages; Zone page shows purpose, rules, leaders, member count, upcoming activities
- [x] Data: `zones`, `zone_members`, `zone_invites`, `zone_join_requests`, `zone_rules`, `zone_locations` + indexes, cursor pagination
- [x] Tests: unit policy matrix, integration constraints, E2E create → visibility/join policy → request/join → appoint moderator, IDOR, keyboard/mobile

### 2.2 Safety basics (FR-SAFE-01–03)

- [x] Report intake for users/Zones/activities with reasons + rate limits; duplicate open report refused; reporter hidden from reported users
- [x] Block users (immediate: profiles 404 for each other, hidden from discovery, join blocked) and mute Zones/categories; unblock/unmute from Settings
- [x] Shared signed Cloudinary upload service for Zone covers: intent authorization, allowlist/size/dimensions, opaque IDs, server folders, quotas, EXIF stripping, server-side completion verification
- [x] Required safety guidance on Zones; prohibited-content screening on Zone/activity text fields
- [x] Data: `reports`, `blocks`, `mutes`, `uploaded_assets` + indexes
- [x] Tests: unit upload/report/block policy, integration signed-intent/quota checks, E2E report + block effect

### 2.3 Zone Radar (FR-GEO-01–10)

- [x] Manual city/area search first (no permission); optional one-shot geolocation with denied-permission fallback; no background tracking
- [x] Coarse storage only (2-decimal rounding/geohash, bounded boxes); disable/clear location; people layer flag + explicit opt-in (off by default)
- [x] Map + equal list views, radius/category/date/format/accessibility filters; Leaflet + MapTiler tiles; Geoapify adapter with timeout/fallback, 30-day cache, rate limits
- [x] Bounded indexed discovery queries, cursor pagination, public Zones only, distance bands only, muted/blocked exclusions, empty states
- [x] Data: `user_location_preferences`, `zone_locations`, `activity_locations`, `saved_places`, `geocode_cache` + indexes
- [x] Tests: unit rounding/bands/filters/cursors, integration bounded queries + private exclusion, E2E manual city map+list, geolocation denied, mobile keyboard

### 2.4 Activities (FR-ACT-01–06)

- [x] Authorized Zone roles create activities with title, description, format, start/end, timezone, capacity, venue privacy, eligibility, host, safety notes, cancellation policy; capacity ≥ 0 and start < end enforced
- [x] Members RSVP/cancel RSVP with capacity state (waitlist deferred → clear "full"); transactional capacity; unique `(activity_id, user_id)`
- [x] Manual attendance by organizers; activity pages show host, rules, approximate area, participant count, report; exact venue/join link access-controlled
- [x] Zone link now (+ nullable future columns); safety notes and cancellation policy on page; intake screens prohibited content
- [x] Data: `activities`, `activity_rsvps`, `activity_attendance`, `activity_locations` + indexes
- [x] Tests: unit timezone/capacity/venue policy, integration RSVP race/unique constraint, E2E create → RSVP → cancel → attendance, venue leak

### 2.5 Gate

- [x] All 2.1–2.4 boxes verified; no open security/privacy blockers
- [x] Private Zone and private venue leak tests pass across pages, APIs and error messages
- [x] Location never exact in any profile/discovery/map/activity response; manual location works; permission denial does not block the app
- [x] MVP acceptance criteria 2 and 3 (SRS 17.2) pass
- [x] E2E desktop + mobile + keyboard-only flows pass; `node scripts/testlint.js --e2e` passes
- [x] Owner review notes recorded for the new Zone, Radar, Activity and safety screens
  - Next action: owner reviews those screens on desktop and mobile and records notes here; then commit the pending `db/schema.db`, `db/indexes.db`, `configs/playwright.config.ts` and the 12 per-route `loading.tsx` files (ask the owner before starting the commit chain).

## Phase 3 — The quest loop

### 3.1 Problem board

- [x] Problem submit/support/comment/status transitions with history/audit, leader conversion to linked quest draft, cursor list, report target, rate limits, safety screening
- [x] Unit `quests-policy.test.ts` (12), integration `phase3.test.ts` (3) and E2E `phase3-quests.spec.ts` (desktop + mobile) pass
- [ ] Open: problem attachments via signed uploads

### 3.2 Quests and teams

- [x] One-time quests with fields, lifecycle state machine, locked rules with versioned amendments + notices/outbox, cancellation with reason, manual teams (create/join/invite/accept/decline/capacity/transfer), declared contribution
- [ ] Open: per-user timezone deadline display test, optional team tasks

### 3.3 Submissions and voting

- [x] Structured text/link evidence submissions, review states with reasons/audit, author revisions, withdraw, eligibility snapshot, one changeable vote per voter, no self-vote, hidden totals before close
- [ ] Open: signed file uploads to `submission_assets`, per-quest vote mode selector (community default built)

### 3.4 Results and growth

- [x] Deterministic finalization transaction, tie-break by votes then earliest submission, idempotent XP/badge/portfolio writes, leaderboard snapshot, admin-only audited result adjustments, growth summary on profile
- [x] Double finalization verified (zero duplicate results/XP/badges) in integration + E2E
- [ ] Open: rollback/concurrency stress tests, adjustment UI tests

### 3.5 Gate

- [x] Full loop E2E passes on chromium-desktop + chromium-mobile; `node scripts/testlint.js --e2e` passes (lint, typecheck, 150 unit, build, 28 E2E)
- [ ] Open: keyboard-only pass, owner review, the 3.1–3.4 open items above

## Phase 5 — Launch readiness and pilot

### 5.1 Manual launch checks

- [ ] Manual walkthrough of every main flow on desktop and mobile (sign-in, onboarding, Zones, Radar, activities, quest loop, safety reporting, quest games, settings/rights). Owner manual action; walkthrough not yet performed. Fix blockers found by hand.
- [ ] Resilience by hand (provider timeout, email failure, upload failure, database unavailable, reconnect/retry). Owner manual action; not yet performed.
- [ ] Record what was checked by hand in `LOG.md`/`PROGRESS.md`. Pending the two owner walkthroughs above; automated checks are not a substitute.

### 5.2 Quality targets

- [ ] WCAG 2.2 AA on main flows (keyboard, focus, error announcements, reduced motion). Code prerequisites exist (skip link, focus-visible styles, reduced-motion rules, equal map list) but full audit/measurement is pending Phase 6 and owner review.
- [ ] LCP ≤ 2.5s and API p95 < 500ms on representative conditions. Requires staging/production measurement; static audit found bounded queries and indexes, but no measurements were taken.
- [x] Verify all feeds/maps/discovery/submissions are paginated/bounded, images transformed/lazy-loaded, and private data is never cached across users. Verified 2026-12-23: list queries across feeds, discovery, quests/submissions, activities, teams, zones, safety/admin use cursor pagination or explicit `LIMIT` caps; Cloudinary delivery URLs apply transform params; list/gallery images use lazy loading or sized Next Image (Zone detail cover is the above-the-fold hero; upload preview is local); shared API responses (`ok`/`errorResponse`/`route`), health and cron routes send `Cache-Control: private, no-store`. See `docs/OPERATIONS.md`.

### 5.3 Operations

- [ ] Separate production secrets/environment from local/preview; OAuth callbacks, database branch/project, Cloudinary folders and test data isolated; secrets absent from source/logs/client bundle. Code/docs implemented (structured log redaction, `NEXT_PUBLIC_*` limited to app URL/MapTiler/Sentry DSN, `.env` gitignored, runbook table); owner/Vercel/Neon/Google/Cloudinary configuration and verification pending.
- [ ] Database backup/snapshot configured and restore tested to a separate database with documented RPO/RTO. Procedure, proposed RPO (<=24h daily snapshot or <=15m with PITR) and RTO (<=4h best effort) documented in `docs/OPERATIONS.md` section 3; owner Neon backup/restore test pending.
- [ ] Monitoring/error tracking, structured logging without sensitive data, health check, quota alerts and cost ceilings documented; rate limits/feature flags verified in production config. Code/docs implemented: JSON logs (`src/lib/observability/`), Sentry wiring with PII/data collection disabled and scrubbing, DB-backed `/api/v1/health` returning 200/503, admin health flags, quota/cost table; owner must configure Sentry DSN/alerts/uptime monitor and verify production flags and rate limits.
- [ ] Rollback plan for every migration/deployment; backward-compatible migrations; incident runbook and moderation/support response owner. Rollback rules and incident runbook documented in `docs/OPERATIONS.md` sections 4 and 6; owner must name the moderation/support response owner, review migration compatibility for the launch release and record approval.
- [ ] CI/CD: required checks pass before deploy; preview isolated; post-deploy smoke test login, profile, Zone discovery, quest read, report action and health endpoint. CI already runs lint, typecheck, unit tests and build; `scripts/smoke-check.mjs` (`npm run smoke -- <url>`) checks health, public pages and signed-out redirects. Owner must enable required checks/branch protection, verify preview isolation and run authenticated manual smoke checks after deploy.

### 5.4 Pilot

- [*] Seed 3–5 Zones with real leaders, activities and quests; distinguish seeded/demo content; seed only demo/staging as appropriate. Owner/business content and accounts required. (Agent: validating and fixing demo seed on local throwaway DB.)
- [ ] Invite 30–50 people; name moderation/support owner and response workflow; use public/approved venues and group activities for early offline pilots. Owner action.
- [ ] Track weekly active contributors, report response, retention and north-star metrics; set up feedback channel and weekly review. Owner action.

### 5.5 Gate and changes

- [ ] All 13 MVP acceptance criteria met with Phase 6 automated proof. Pending Phase 6 and owner verification.
- [ ] Production launch gate passes (domain/HTTPS/OAuth callbacks, legal/safety/contact pages, age/location privacy, role/access control, upload/media privacy, backup/restore, monitoring/alerts/rate limits/quotas, moderation owner/response plan, seeded active Zones/leaders/events/quests, known limitations). Owner launch decision and external-account checks required.
- [ ] Pilot feedback triaged into fix now / backlog / reject in `LOG.md`; fixes made before expansion; launch decision recorded. Pending pilot.

## Session notes

- 2026-12-24 (owner request: quests list, detail comments, join fix): Changed `/quests` so the quest list shows as rows (one row per quest, whole row is the link) instead of a grid of cards. Added a quest comments feature on the quest detail page: `db/schema/009_quests.sql` + `db/indexes/quests.sql` now include `quest_comments`, migration `1729000000011_phase3_quest_comments.sql` adds it to existing databases, plus repository/service (`addQuestComment`), API `POST /api/v1/quests/[id]/comments`, and a Comments section on `/quests/[id]`. Comments require Zone membership and are rate-limited (`questComment`). Fixed "Join quest" when the viewer is not a Zone member: the API now returns a clear 403 `ZONE_MEMBERSHIP_REQUIRED` ("Join this Zone before you join its quests.") instead of "Quest not found.", and the detail page shows a Join the Zone link and hides the join button for non-members (`viewerInZone` added to quest detail). Verified: `npm run typecheck`, `npm run lint` and `npm run build` pass. Not verified: no browser check of the new row list, comments or join flow; migration 0011 not applied to live Neon (owner must back up and apply it before the comments page works on the live database).

- 2026-12-24 (database audit/refactor): Split the legacy monolith SQL into `db/schema/001`–`019` + `090`–`093`, `db/indexes/` (15 files) and `db/seeds/` (4 files); added `db/README.md` and gitignored `db/reset.db`; removed `db/schema.db`, `db/indexes.db`, `db/seed.db` and updated active docs references (`AGENTS.md`, `docs/get_env.md`, `docs/OPERATIONS.md`, `docs/DECISIONS.md`, migration header comments). Added `db/migrations/1729000000010_db_integrity_and_index_cleanup.sql` (Up + tested Down) with JSON/team-role checks, cross-table integrity triggers/functions, 6 added indexes, 7 rewritten indexes, 8 removed redundant indexes/constraints. Verified on local throwaway PostgreSQL 18: `db/reset.db` (76 tables, 220 indexes, 33 triggers, 6 functions; 20/1/4/2 seeds); seed re-run idempotent; full `node-pg-migrate` chain + migration 0010 up/down/up; migration-up vs fresh schema-only dump structurally equal; integrity checks reject invalid cross-quest/cross-game rows and accept valid rows; unit tests 159/159 pass. Integration assertions 13/13 passed but 3 suites failed in `afterAll` because the existing append-only `audit_logs` trigger blocks test cleanup (pre-existing, not fixed here). Not verified: live Neon migration, E2E, production smoke; live Neon remains behind (last seen 29 tables) and requires owner backup/reconciliation/approval. Next action: owner backs up Neon and applies migration 0010 after reconciling migration history; then run production smoke or review `docs/DATABASE_AUDIT.md`.

- 2026-12-24 (Phase 5 commit review): Reviewed the four Phase 5 commits on `v1` (`caf98e3`, `10b809a`, `fc91411`, `ada3452`; diff `9cac012..ada3452`, 29 files). Confirmed the docs were updated in `ada3452` and match the code: structured JSON logs with redaction and server `console.*` replaced, optional scrubbed Sentry with PII/data collection off, DB-backed `/api/v1/health` (200/503, 3s timeout), `Cache-Control: private, no-store` on shared API/health/cron responses, refactored outbox cron wrapper, `docs/OPERATIONS.md` runbook (linked from README/SECURITY_PRIVACY/get_env), `scripts/smoke-check.mjs` (`npm run smoke -- <url>`) and new env/observability unit tests. Only PHASES 5.2 third bullet is ticked; Phase 5 is NOT complete. Verified locally: `node scripts/testlint.js` lint/typecheck/unit PASS (13 files/159 tests); `npm run build` PASS (82 routes); production server `node scripts/smoke-check.mjs http://localhost:3100` 16/16 PASS (health 200 with database ok, 9 public/legal pages, 6 signed-out redirects). Not verified: Playwright E2E, live-DB integration, browser Sentry delivery, and all owner/manual/external items (5.1 walkthrough/resilience, 5.2 WCAG/LCP/p95 measurements, 5.3 separate secrets/OAuth/Cloudinary/Neon backup-restore/Sentry-uptime/quota alerts/rollback/CI-CD production checks, 5.4 pilot, 5.5 launch gate). No code changes made. Next action: owner completes `docs/OPERATIONS.md` section 8 and records evidence here; do not tick 5.1/5.3/5.4/5.5 boxes without evidence.

- 2026-12-23 (Phase 5 readiness slice): Implemented and documented the safely executable Phase 5 work; only PHASES 5.2 third bullet ticked. Code: structured JSON server logs with field/value redaction (`src/lib/observability/`), all server `console.*` calls replaced, optional Sentry error tracking (`src/instrumentation.ts`, `src/instrumentation-client.ts`, `src/lib/observability/sentry.ts`, `src/app/error.tsx`, `src/app/global-error.tsx`) with PII/data collection disabled, event scrubbing, runtime channel injection disabled and no session replay; `/api/v1/health` now pings Postgres (3s timeout) and returns 200 `ok` or 503 `degraded` with no-store; admin health Sentry flag accepts either DSN and lists map tile/cron flags; shared API `ok`/`errorResponse`/`route` responses send `Cache-Control: private, no-store`; outbox cron route reuses the shared wrapper and structured logging; public env parsing only reads `NODE_ENV` and `NEXT_PUBLIC_SENTRY_DSN`. Docs: added `docs/OPERATIONS.md` (environment/secret isolation table, monitoring/Sentry, quota alerts and zero-cost ceilings, backup/restore procedure + proposed RPO <=24h (<=15m with PITR) and RTO <=4h best effort, migration/deployment rollback, CI/CD smoke, incident runbook, known limitations, owner checklist) and linked from README/SECURITY_PRIVACY/get_env. Smoke: `scripts/smoke-check.mjs` + `npm run smoke -- <url>` checks health, public/legal pages and signed-out redirects. Verified: `node scripts/testlint.js` PASS (lint, typecheck, 13 test files/159 unit tests incl. new observability redaction tests, production build of 82 static/dynamic routes); final production build served locally on port 3100 with `npm run smoke -- http://localhost:3100` 16/16 PASS, health HTTP 200 `{status:"ok",checks:{database:"ok"}}` with `cache-control: private, no-store`, clean server startup. Not verified: Playwright E2E, live-DB integration tests, browser Sentry delivery, owner manual walkthrough/resilience, WCAG/LCP/p95 measurements, any external account/backup/pilot/launch gate. Next action: owner works through `docs/OPERATIONS.md` section 8 (manual desktop+mobile walkthrough/resilience, measurements, separate preview/production secrets and OAuth callbacks, Neon backup + restore test, Sentry/uptime/quota alerts, moderation/support owner, pilot seeding/invites/metrics) and records evidence here; do not start Phase 6 work in this Phase 5 pass.

- 2026-12-23: Code-quality pass on branch `code-quality-improve` (one final commit; not merged). Split the 7 files over 1,000 lines into cohesive implementation modules behind unchanged public facades: moderation service/repository (2,117 and 1,363 lines), games service/repository (1,296 and 1,060), quests service/repository (1,782 and 1,279), and `AdminConfigManager.tsx` (1,044). No API, schema, auth, business-behavior, CSS or dependency changes. Verified: `node scripts/testlint.js` PASS (lint, typecheck, 152 unit tests, production build of 83 routes). Not verified: Playwright E2E and live-database integration in this pass. Next action: owner reviews the diff and approves merging `code-quality-improve` into `v1`; Phase 5 has not been started.

- 2026-12-23: Owner visually reviewed Phase 4 on desktop and mobile and approved gate 4.5.3 with no new notes. Gate 4.5.3 is now complete; starting the approved Phase 4 commit chain on `v1`.
- 2026-12-23: Completed Phase 4 on `v1`. Added missing `/appeals` page, suspended-user appeal form, `SafetyNotice` on activity/quest/game-event pages, Zone-restricted post/comment blocking, game-event prohibited-content screening, server-enforced game end/submission windows, global announcement wiring + CSS, and idempotent game reminder/result notifications via `GET /api/cron/game-events`. Tick 4.1–4.4 and gate 4.5.1–4.5.2 in `PHASES.md`. Verified: `npm run lint` PASS (fixed 3 `react-hooks/set-state-in-effect` errors in game event/admin/player components); `npm run build` PASS (83 routes, TypeScript included); temporary service smoke against throwaway Postgres (DB schema applied cleanly, memory-match event session → 800 score → standings, safety report→urgent case→warn action→appeal→block→audit rows, reminder/result notification dedupe); temporary Playwright route review desktop + mobile (admin/owner/member pages, announcements, no console errors). Not verified: owner visual review/notes for gate 4.5.3, keyboard-only pass, Phase 4 automated unit/integration/E2E tests (deferred to Phase 6), runtime browser click-through of game play UI beyond route render. Migration cleanup remains: Phase 4 has only migrations 0008 (trust/communication/games/rights) and 0009 (indexes); no extra migration files found. Next action: owner reviews Phase 4 screens on desktop + mobile and records notes; then ask/approve commit chain (currently uncommitted Phase 4 code/docs/migrations).
- 2026-12-23: Completed the Phase 3 quest loop on `v1`. Reviewed the uncommitted diff (quests module, API routes, `/quests` page, schema/migrations) and filled the gaps: problem comments/report target/status API, quest transition/amend, teams invitations/transfer, submission review/withdraw, admin-only result adjustments, growth summary on profile, quest detail page and full loop UI. DB: added migration `1729000000006_phase3_report_target_and_badges.sql` (reports target `problem`, seeded `quest_completed` badge), synced `db/schema.db`/`db/indexes.db`/`db/seed.db` and Phase 3 indexes. Applied migration 6 + indexes to the throwaway Postgres test cluster at `127.0.0.1:5433/zonbify_test`. Verified: typecheck, lint, unit (12 new quests policy tests, 150 total), integration `phase3.test.ts` 3/3 (full loop, double-finalization idempotency, IDOR, rate limit) and full `node scripts/testlint.js --e2e` PASS (150 unit, build ~30s, 28 E2E incl. Phase 3 desktop + mobile). Not verified: owner visual review, keyboard-only pass, problem attachments, submission signed uploads, per-user timezone display, rollback/concurrency stress. Next action: owner review of the new quests UI, then decide commit chain; close remaining 3.5 items.

- 2026-12-22: Session started on `v1`; restored `refernce.html`. Owner decisions: reference-first hybrid UI, real Google auth (no mock), gitignored `.env` placeholders (never `.env.local`), pure PostgreSQL SQL files for Neon, ask before final commit chain, keep existing skills + `react-spinners`.
- 2026-12-22: Fixed mobile-only burger showing on desktop public sidebar (CSS specificity) and added menu close behaviors; public + app main now both have left/right ink borders with 16px right gutter and transparent grid background; collapse arrow centered exactly on sidebar border with inward/outward chevrons. Hero now shows only the mascot; logo sticker moved to marketing footer. Marquee fixed to six copies shifting one group (seamless at wide widths); sidebar arrow centered on right border and push verified via Chromium (252→96px). All Phase 1 work committed in a short commit chain on `v1` after owner approval.
- 2026-12-22: Added global fixed loading overlay with centered animated Diamond pixel loader and dimmed backdrop (`LoadingState`, `Diamond`, root + nested `loading.tsx`, onboarding pending uses Diamond); fixed pixel animation so it is visible from the first frame; hardened Neon pool timeout/keepalive/error handling and graceful session lookup (DB verified initialized); moved `ThemeScript` to a server component to remove the inline-script React warning; moved theme toggle to profile header and removed it from sidebar/mobile top bar. Verified loader overlay at 1280x800 centered (640,400), 6+ pixels visible from t=0; desktop/mobile keyboard-only onboarding on live Neon with temp users cleaned up; `node scripts/testlint.js --e2e` passed (47 unit, build, 10 E2E).
- 2026-12-22: Nav/UI polish: Material Symbols inline SVGs (`src/components/layout/MaterialIcon.tsx`), icon-only theme toggle, collapsible desktop sidebar (`AppShell`, `zb_sidebar` cookie) with arrow on right border and animated push of `.app-main`, side ink borders on `.app-main`, centered mobile topbar/bottom nav, outlined "Change your world." text, seamless always-moving marquee. Docs synced (`docs/DECISIONS.md`, `docs/get_env.md`, `docs/SRS.md` §11.2, `PROGRESS.md`).
- 2026-12-22: Owner asked to hardcode the MapTiler tile URL/attribution in code and keep only the key in env; `.env.example` map vars replaced by `NEXT_PUBLIC_MAPTILER_KEY`, config added at `src/lib/maps/config.ts` (+ unit tests), docs updated.
- 2026-12-22: Owner renamed env vars in `.env.example`; code/docs/tests/CI/migrate scripts updated to `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET`, `AUTH_GOOGLE_REDIRECT_URI`, `NEON_DATABASE_URL`, `NEON_DATABASE_URL_UNPOOLED`. Maps switched to free-tier MapTiler tiles and Geoapify geocoding (default `GEOCODING_PROVIDER=geoapify`), recorded in `docs/DECISIONS.md` and `docs/get_env.md`.
- 2026-12-22: Built Phase 1 code (historical note; see later notes for final status): env, DB SQL, users/auth modules, NextAuth config, split vanilla CSS, UI/shell/states, marketing, sign-in, onboarding, home, profile, settings, public profile, placeholders, error/not-found. Added focused unit tests (env, permissions, users schema, username, rate limit) and Playwright smoke tests (not run). `node scripts/testlint.js` passed lint, typecheck, unit (42 tests), build. Not verified: live Neon SQL, live Google sign-in, e2e run. Next action: owner review + provide real env, then ask/commit chain.
- 2026-12-22: Verified the teammate's Phase 2 claim (diff `e29417e..31a7fbd`, 121 files, +19646/-103). Built only, not verified: typecheck/unit(138)/build pass; live Neon has both Phase 2 migrations and all 29 tables; integration suite skipped 6/6 and Phase 2 E2E skipped (manual `TEST_DATABASE_URL` points at unreachable `localhost:5432/zonbify_test`), so `testlint --e2e` can pass without running them. No Phase 2 session note in the commit's `LOG.md`; `db/schema.db`+`db/indexes.db` in the commit still have only Phase 1 DDL; commit deleted 4 shared `loading.tsx` files and the 12 per-route replacements are untracked; `configs/playwright.config.ts` and comment-only migration edits are uncommitted. PHASES.md now records this status; no Phase 2 box ticked. Next action: provide a working test database URL and re-run integration + E2E, then commit the pending files and tick boxes.
- 2026-12-22: Finished the Phase 2 gate. Started a throwaway PostgreSQL 18 cluster from the installed `C:/Program Files/PostgreSQL/18/bin` binaries (data dir in `%LOCALAPPDATA%/Temp/zonbify-test-pg`, port 5433, no system service touched), created `zonbify_test`, applied `db/schema.db`, `db/indexes.db`, `db/seed.db`, and ran every check with `TEST_DATABASE_URL` **and** `NEON_DATABASE_URL` pointed at it (the module services read `NEON_DATABASE_URL`, so both must match or zone writes fail with an FK error). Results: integration `tests/integration/phase2.test.ts` 6/6 pass; `phase2-zones` 6/6 on chromium-desktop and 6/6 on chromium-mobile; `phase2-activities` and `phase2-safety` pass on both projects; typecheck, unit (138), build pass. `node scripts/testlint.js --e2e` with the same overrides: PASS lint, typecheck, unit (138), build, E2E 26/26. Ticked 2.1–2.4 and all gate boxes except owner review in `PHASES.md` and `LOG.md`. Repeat the run: `"C:/Program Files/PostgreSQL/18/bin/pg_ctl.exe" -D "$LOCALAPPDATA/Temp/zonbify-test-pg" -o "-p 5433 -c listen_addresses=127.0.0.1" -l "$LOCALAPPDATA/Temp/zonbify-test-pg/server.log" start`, then export both URLs to `postgresql://zonbify@127.0.0.1:5433/zonbify_test`. Not verified: owner visual review. Still uncommitted: `db/schema.db`, `db/indexes.db`, `configs/playwright.config.ts`, migration comments and 12 per-route `loading.tsx` files.
- 2026-12-22: Renamed `phases.md` to `PHASES.md` and expanded Phases 2-5 into detailed master-prompt checklists (scope, requirement IDs, decisions, data, security/privacy, tests and gate evidence). Updated references in `AGENTS.md`, `README.md`, `docs/DECISIONS.md`, `LOG.md`, skills. Final Phase 1 commit prepared; not verified locally: remote CI/preview deploy (requires push + Vercel).

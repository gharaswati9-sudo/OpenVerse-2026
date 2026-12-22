# Zonbify build plan — master prompt for every phase

This file is the build plan and operating prompt for everyone implementing Zonbify, human or agent. Phases 1–4 build the pilot (SRS Releases 0–1). Phase 5 verifies, launches and handles changes. Every phase has 4 build steps and a step 5 gate.

**Rule:** tick `[x]` only when the work is built **and verified**. No outside users before Phase 5 passes.

---

## How to use this file (start here every session)

1. Read `AGENTS.md`, then `PROGRESS.md`, then this file (`PHASES.md`), then `LOG.md`, in that order.
2. In `LOG.md`, resume the current `[*]` task. If none is marked, mark the first `[ ]` task `[*]` before starting it.
3. Read the matching skill (`skills/`) and only the `docs/` sections needed for the step. Search `docs/SRS.md` by requirement ID; do not load the whole SRS into context.
4. State a short plan (a few lines) before writing code.
5. Work on one step at a time, in order. Never skip an open gate. Never start a later phase while a gate is open.
6. Finish a step only when its Definition of Done below is true. Then tick its boxes here, update `PROGRESS.md`, and record what changed, what was verified, what was not verified, and the exact next action in `LOG.md`.
7. If you stop, fail or run out of context: leave the exact next action in `LOG.md` so the next person can continue without guessing.
8. Ask the owner before: destructive migrations, deleting data, changing auth/permission rules, adding paid services, deploying to production, pushing, or starting a final commit chain. Commit messages are one simple line only; never add a body, footer, emojis or AI/tool mentions.

### Priority when documents disagree

`docs/DECISIONS.md` > `docs/SRS.md` > other `docs/` > `PHASES.md` wording. Never guess silently: report the conflict and follow the higher-priority document.

### Non-negotiable engineering rules

- Modular monolith: Next.js App Router, TypeScript strict, one PostgreSQL database. No microservices at launch.
- **No Tailwind.** Vanilla CSS split under `styles/css/` (`tokens`, `base`, `layout`, `responsive`, `components/*`, `pages/*`), imported from `src/app/globals.css`. No raw hex in TSX.
- **No Prisma or ORM.** Parameterized SQL only; only `src/lib/db` and module repositories touch the database. `node-pg-migrate` for migrations with SQL mirrored under `db/migrations/` and the `db/*.db` scripts.
- Business logic lives in `src/modules/*`; route handlers and server actions are thin adapters. Components do not contain domain logic.
- Authorization is checked **server-side on every protected read and write**. Never trust client-sent user IDs, roles, capacities, vote counts, XP amounts or rewards.
- Validate every request with Zod on the server. Client validation is for usability only.
- Rate limits on login/callback, username changes, Zone creation, invites, comments, reports, votes, uploads, geocoding and room tokens, using the existing Postgres rate limiter (`src/lib/rate-limit`) unless a managed free-tier service is approved.
- Security baseline: IDOR protection, role-escalation tests, CSRF-safe writes/Origin checks where appropriate, XSS escaping, upload allowlists + signature/decoded-type validation, security headers, no secrets in logs/client bundles/error messages.
- Privacy baseline: location is optional and revocable; one-shot geolocation only; no background/continuous tracking; store coarse area/geohash/rounded coordinates; **never expose exact user location** in profiles, discovery results, map responses or error messages. Venue exactness is access-controlled.
- Uploads: signed direct-to-Cloudinary uploads. Server verifies user, parent resource and upload intent before signing; validate real file type and size; opaque asset IDs; never trust client public IDs/folder paths; strip EXIF/GPS from public images; enforce quotas; no executables/archives/office docs in MVP.
- Use transactions for capacity/join/leave races, voting, finalization, XP awards and any invariant that can race. Use the `job_outbox` for notifications/email/provider side effects; never send email inside a critical DB transaction.
- All lists/feeds/maps must be bounded, indexed and cursor-paginated. Validate viewport/bounds/radius inputs. No unbounded queries and no returning the entire user base.
- Use shared UI states: `LoadingState` (centered Diamond pixel loader), `EmptyState`, `ErrorState`, `DeniedState`, `OfflineBanner`. Anything belonging to a later phase renders `PlannedCard` saying **"Planned in Phase N"** (use "Planned after Phase 5" for Release 2 learning features).
- Accessibility target: WCAG 2.2 AA on primary flows; keyboard-only works; logical focus order; visible focus; errors associated with inputs; map has an equal list alternative; never rely on color alone; respect `prefers-reduced-motion`.
- Env: only `.env` (gitignored) and `.env.example` names; `.env.local` is forbidden. Read env only through `src/lib/env.ts`; never invent env names. Free-tier-only providers.
- Do not add a dependency without saying why. Use existing libraries and patterns.
- Deferred until the plan says so: DMs, live audio/video/screen sharing, payments, AI features, algorithmic matching, realtime chat/presence, recurring quest chains. Do not build them early.
- Keep root clean: app code in `src/`, styles in `styles/css/`, SQL in `db/`, tests in `tests/`, scripts in `scripts/`, tool configs in `configs/`.

### Definition of Done for every build step

A step is done only when all of these are true:

- [ ] Schema/migrations (if any) exist with keys, unique/check constraints, FKs, deletion policy and indexes; SQL is mirrored in `db/` and `db/migrations/`; no destructive migration without approval.
- [ ] Domain service + Zod schema + repository implemented in `src/modules/*`; route handlers/server actions thin; authorization matrix checked server-side for every role (owner/leader/moderator/member/stranger/admin).
- [ ] Rate limits, audit records for privileged actions, outbox events and transactions added where the step requires them.
- [ ] UI completes the user journey on desktop and mobile with keyboard-only operation, shared loading/empty/error/denied states, and no horizontal overflow.
- [ ] Focused unit tests cover risky logic (permissions, state machines, calculations, privacy, validation). Integration tests cover DB constraints/transactions where feasible against a safe test database (never production data). E2E covers the critical journey.
- [ ] Security/privacy checks for the step pass: IDOR, role escalation, private-resource leakage, location precision, XSS, CSRF, rate limits.
- [ ] `node scripts/testlint.js --e2e` passes; browser console has no errors; manual visual check completed.
- [ ] `LOG.md`, `PROGRESS.md` and the boxes in this file are updated; session notes say what changed, what was verified, what was not verified and the exact next action.
- [ ] Commits (only after owner approval for a final chain): meaningful single-line conventional commits, no unrelated files/secrets.

### Cross-phase conventions

- **Modules** (extend as needed): `zones`, `discovery`, `activities`, `problems`, `quests`, `teams`, `submissions`, `voting`, `rewards`, `moderation`, `notifications`, `rooms`, `learning` (later release), plus shared `src/lib/storage`, `src/lib/email`, `src/lib/observability`.
- **Routes:** app pages stay inside the existing shell routes (`/zones`, `/radar`, `/activities`, `/quests`, `/rooms`, `/inbox`, `/settings`, `/profile` + detail routes). API endpoints are versioned under `/api/v1`. Route handlers and server actions call domain services only.
- **Database:** UUID primary keys, `timestamptz` instants, explicit timezone identifiers for event display, `created_at`/`updated_at`, soft deletion only where justified. Re-read `docs/SRS.md` §9.1 for the constraints/indexes that apply.
- **Testing:** risky domain logic gets unit tests; schema constraints and transactions get integration tests; each gate needs an E2E journey; security tests are required for gates, not optional.
- **Feature flags:** keep expensive/incomplete modules disabled via existing flags (`FEATURE_REALTIME_CHAT`, `FEATURE_LIVE_ROOMS`, `FEATURE_PEOPLE_RADAR`) and add new names only through `.env.example` + `src/lib/env.ts` + `docs/get_env.md`.
- **Loading / theme:** use the shared `LoadingState`/Diamond loader; the theme toggle lives in the profile page header per owner decision.

---

## Phase 1 — Foundation (complete)

**1.1 Scaffold**

- [x] Next.js app around the existing `package.json` (do not overwrite kit files); strict TS, vanilla CSS + shadcn-style UI primitives (Tailwind removed per `docs/DECISIONS.md`)
- [x] Configs: eslint, prettier, vitest, playwright, commitlint, husky + lint-staged; CI (lint, typecheck, test, build)
- [x] `src/lib/env`: Zod validation, fail fast

**1.2 Database**

- [x] Neon dev + test databases; pooled URL for app, direct URL for migrations
- [x] Migrations: identity tables, `audit_logs`, `job_outbox`, `rate_limits`; seed script (SQL files written/mirrored; live Neon verified: 11 tables, 12 indexes, 20 skills)
- [x] Confirm PostGIS; record result in DECISIONS (pure PostgreSQL for now, no PostGIS)

**1.3 Auth and onboarding** (FR-AUTH-01–04, 06, 07)

- [x] Google sign-in via Auth.js database sessions with real provider and secure cookies (verified on owner's env)
- [x] Onboarding: display name, unique username, 18+ confirmation, interests, optional skills/city (verified live on desktop + mobile, keyboard-only)
- [x] `src/lib/permissions` policy layer with unit tests; Postgres rate limiter

**1.4 Shell and profile** (FR-PROF-01–03, 05)

- [x] Design tokens and split CSS under `styles/css/`, imported in `globals.css`
- [x] Desktop side nav, mobile bottom nav, top bar, state components (loading/empty/error/denied/offline), theme toggle on profile header
- [x] Marketing page, profile, public profile, privacy settings, settings, Phase 2+ placeholder cards
- [x] Planned cards for later-phase routes

**1.5 Gate**

- [x] A new user can sign in and onboard on mobile and desktop; keyboard-only works; live Google + Neon verified by owner; local lint/typecheck/unit/build/E2E pass
- [x] Owner review notes applied; Phase 1 commit chain completed on `v1`

---

## Phase 2 — Zones and discovery

**Goal:** members can create and join safe Zones, configure visibility/roles, report/block, discover nearby Zones and activities without exposing exact location, and RSVP to activities with safe venue handling.

**Status at 2026-12-22 (commit `31a7fbd`):** code is written and the gate below is verified. Evidence from this check:

- `node scripts/testlint.js --e2e` PASS (lint, typecheck, unit 138 tests/11 files, build, E2E 26/26) with `TEST_DATABASE_URL` and `NEON_DATABASE_URL` pointed at a reachable test database.
- Integration: `tests/integration/phase2.test.ts` 6/6 pass against a disposable Postgres 18 cluster (`db/schema.db`, `db/indexes.db`, `db/seed.db` applied; `TEST_DATABASE_URL` and `NEON_DATABASE_URL` both pointed at it).
- E2E: `phase2-zones` 6/6 pass on chromium-desktop and 6/6 on chromium-mobile; `phase2-activities` and `phase2-safety` pass on both projects.
- Live Neon has both Phase 2 migrations and all 29 tables (`zones`, `zone_members`, `zone_invites`, `zone_join_requests`, `zone_rules`, `zone_locations`, `reports`, `blocks`, `mutes`, `uploaded_assets`, `user_location_preferences`, `saved_places`, `geocode_cache`, `activities`, `activity_rsvps`, `activity_attendance`, `activity_locations`).
- Still open: no manual desktop/mobile/keyboard review by the owner is recorded, so the owner-review box stays unticked. How to repeat the run is in the 2026-12-22 session note in `LOG.md`.
- Note: commit `31a7fbd` still ships Phase 1-only `db/schema.db`/`db/indexes.db` and no route `loading.tsx`; both are fixed in the working tree and must be committed with this gate.

**Preconditions:** Phase 1 gate passed. Before starting geo queries, re-check PostGIS availability on the chosen Neon plan. Current decision (`docs/DECISIONS.md`): **pure PostgreSQL, no PostGIS** — do not enable it without owner approval. Use coarse areas/geohash/rounded coordinates and bounded indexed queries until that changes.

**Decisions already made for this phase:** MapTiler tiles + Geoapify geocoding adapters (free plans; only `NEXT_PUBLIC_MAPTILER_KEY`, `GEOCODING_PROVIDER`, `GEOCODING_API_KEY` env), waitlists are deferred (show "full" in pilot), people radar is opt-in and disabled by default, profile "connections" is dropped, and no DM/realtime/live media/AI/matching is built.

**2.1 Zones** (FR-ZONE-01–08)

- [x] Create, join, leave, mute and report Zones; enforce visibility (public discoverable, unlisted by link, private/invite-only) and join policy (open, request-to-join, invite-only) server-side on every read/write.
- [x] Zone fields: name, slug (unique), purpose, category, description, cover image, visibility, join policy, local/global scope, optional approximate geographic area, rules, owner. Add anti-spam rate limits on creation/invites.
- [x] Roles per Zone: owner, leader, moderator, member. Owners can appoint/remove leaders and moderators, define guidelines and configure member permissions. Role changes are scoped to the Zone and audited.
- [x] Invites and join requests: create/accept/decline/revoke, unguessable tokens where applicable, expiry, rate limits; never let a client choose its own role or bypass invite-only/private rules.
- [x] Ownership transfer, archive and deletion require explicit confirmation and must resolve active events, prizes and participant records first. No silent hard-delete; use archive/soft-delete where required and preserve audit.
- [x] Zone page shows clear purpose, active opportunities, rules, leaders, member count and recent meaningful activity. Replace the `/zones` PlannedCard with the real list/create flow while leaving non-Phase-2 surfaces as PlannedCards.
- [x] Data (minimum): `zones`, `zone_members`, `zone_invites`, `zone_rules` and role/join-request storage as needed; unique `(zone_id, user_id)` membership; indexes for active/public discovery and slug lookup; cursor pagination.
- [x] Tests: unit permission/visibility/join-policy matrix; integration uniqueness/role constraints; E2E create → configure visibility → join/request → appoint moderator; IDOR tests for private/unlisted Zones and role changes; keyboard/mobile.

**2.2 Safety basics** (FR-SAFE-01–03)

- [x] Report profiles and Zones (and Phase-2 content such as activities/comments) with reason, optional evidence and target type; store reports safely, hide reporter identity from reported users, and add rate limits. Full moderation queue/sanctions/appeals/admin tools belong to Phase 4.1 — build only the intake and minimal status needed here.
- [x] Block another user: server-side checks prevent blocked users from initiating contact or seeing private profile/activity information where technically feasible; handle existing relationships/RSVPs and make block/unblock immediate. Mute Zones and hide content categories.
- [x] Shared signed Cloudinary upload service (`src/lib/storage/`): server verifies user, parent resource and upload intent before signing; allowlist image/video types required by the product; validate file size/dimensions/duration; opaque asset IDs; per-user quotas; strip EXIF/GPS from public images; never trust client public IDs or folder paths. Use it for Zone cover images and profile media needed by this phase; submission evidence comes in Phase 3.
- [x] Enforce required safety notes/guidance entry points on Zone rules; prohibit instructions encouraging trespassing, unsafe repairs, harassment, vigilantism or unapproved public-infrastructure changes in Zone/problem content paths available in this phase.
- [x] Data (minimum): `reports`, `blocks`, `mutes` (or equivalent hide-category preferences) with indexes; link uploaded asset IDs to authorized owners/parent resources. Do not build Phase 4's full `moderation_cases`/`actions`/`appeals` workflow beyond what intake needs.
- [x] Tests: unit upload policy/type/size validation and report/block permissions; integration signed-intent authorization and quota checks; E2E report + block effect; upload spoofing/EXIF-location tests; ensure blocked users cannot access private data.

**2.3 Zone Radar** (FR-GEO-01–10)

- [x] Manual city/area selection works first and requires no browser permission. Optional one-shot geolocation only after explaining the benefit; do not persist exact coordinates; offer clear "use my location once" and fallback when permission is denied. No continuous/background tracking.
- [x] Store only minimum precision: city/area or geohash/coarse rounded coordinates in `user_location_preferences` and coarse `zone_locations`/`activity_locations`/`saved_places`; never return exact user coordinates in any response. Users can disable location discovery and clear saved location; people layer disabled by default and requires explicit opt-in.
- [x] Radar supports map and **equal list** views, radius filters, categories, date filters, online/offline/hybrid and accessibility filters. Map layers: Zones, activities/quests; people only when flag/opt-in allows. Leaflet + MapTiler tiles (`src/lib/maps/config.ts`), Geoapify geocoding adapter with timeout/fallback, city caching and geocoding rate limits; never call public Nominatim at volume.
- [x] Bounded, indexed, rate-limited discovery queries: validate latitude/longitude/radius/bounds, limit page size with cursor pagination, exclude private/unlisted Zones unless authorized, and never return the entire user base from a map viewport query. Re-check the no-PostGIS decision before writing spatial SQL; if staying pure PostgreSQL, add appropriate B-tree/partial indexes and query by coarse area/geohash prefix or bounded box.
- [x] Distance bands or rounded distances only; venue exactness remains access-controlled per activity rules. Empty/no-location states explain how to widen radius or choose a city.
- [x] Data (minimum): discovery/location tables from SRS §9 (`user_location_preferences`, `zone_locations`, `activity_locations`, `saved_places`) plus indexes; do not store exact home/work/movement history.
- [x] Tests: unit rounding/distance-band/privacy/filter parsing; integration bounded query limits and private-Zone exclusion; E2E manual city discovery on map + list, permission-denied fallback, geolocation-denied path; location-inference/IDOR tests; mobile keyboard/list-only use.

**2.4 Activities** (FR-ACT-01–06)

- [x] Authorized Zone roles create activities with title, description, format (online/offline/hybrid), start/end time, timezone, capacity, venue privacy, eligibility, host, safety notes, cancellation policy. Capacity >= 0 and start < end enforced in DB/service.
- [x] Members RSVP, cancel RSVP and see capacity state. Waitlist is **deferred** per `docs/DECISIONS.md` (show "full" and a clear closed state). Capacity/reservation races are handled in a transaction; unique `(activity_id, user_id)` RSVP.
- [x] Organizers check attendance manually; no covert location verification. Activity pages show host, rules, approximate area, participant count and report action. Public pages must not reveal private venue details before the configured access condition; exact venue is exposed only to approved/RSVP'd participants according to organizer settings.
- [x] Support linking an activity to a Zone now; keep nullable link columns for quests/Skill Paths/projects for later phases without building those features. Show organizer safety notes and a basic offline-meetup safety reminder; centralized safety guidance/prohibited-activity screening is completed in Phase 4.1 (FR-SAFE-08/09).
- [x] Data (minimum): `activities`, `activity_rsvps`, `activity_attendance`, coarse `activity_locations`; indexes for status/date/Zone/public discovery; cancellation/idempotency behavior defined.
- [x] Tests: unit schema/timezone/capacity/venue policy; integration RSVP capacity race and unique constraint; E2E create activity → RSVP → cancel → manual attendance; IDOR/private-venue leak tests; mobile/keyboard.

**2.5 Gate**

- [x] All 2.1–2.4 boxes are true and verified; no open security/privacy blockers.
- [x] Private Zone and private venue leak tests pass across pages, APIs and error messages; a stranger/blocked/non-member cannot read private details.
- [x] Location is never exact in any public profile, discovery result, map response or activity response; manual location works and permission denial does not block the app.
- [x] MVP acceptance criteria **2 and 3** pass (SRS 17.2): create a Zone with visibility/join policy and appoint a moderator; discover nearby Zones/activities via manual city or opt-in one-shot geolocation with map/list available.
- [x] E2E desktop + mobile + keyboard-only flows pass for the Phase 2 specs; `node scripts/testlint.js --e2e` passes.
- [x] Owner review notes applied and recorded in `LOG.md`.

---

## Phase 3 — The quest loop

**Goal:** a problem can become a one-time quest; members form manual teams, submit evidence, get reviewed/voted on, and receive an auditable, idempotent result with XP/badges and portfolio entries.

**Preconditions:** Phase 2 gate passed. Notifications are not fully built until Phase 4.2: for quest events required now (e.g. amendments, cancellation), persist the domain notice and an outbox event and show a visible in-app notice on the quest page; do not build the full inbox/preferences/email system yet. No algorithmic team matching, recurring quests, staged chains or Impact Chain UI in the pilot.

**Decisions already made for this phase:** one-time quests only (keep the `quest_instances` table for future recurring support); one changeable vote per voter per quest instance; vote results keyed by quest instance; tie-break = judge score if any, else earliest final submission; default MVP vote mode is community vote after eligibility review; no XP for raw likes/spam/self-votes/repeated low-effort posts/purchases; rewards are non-cash digital recognition in MVP.

**3.1 Problem board** (FR-PROB-01–05)

- [ ] Zone members submit problems/ideas with title, context, category, desired outcome, optional approximate location area, attachments (reuse signed uploads) and safety considerations. Prohibit unsafe instructions (trespass, dangerous stunts, unqualified electrical/structural repairs, harassment, stalking, weapon use, unauthorized public-infrastructure changes).
- [ ] Members can comment, support, refine or report proposals; rate limits and report hooks from Phase 2 apply. Comments/attachments are escaped, size/content validated and safe to render.
- [ ] Authorized leaders mark proposals under review, accepted, converted to quest, duplicate, deferred or declined **with a reason**. Every status change writes history/audit with actor and timestamp; only authorized Zone roles may transition.
- [ ] Conversion creates a linked quest draft (with source link) and preserves history. Keep the data model able to link a proposal to multiple quests, but build only single-problem → quest conversion in the pilot; full Impact Chains are Release 3.
- [ ] Data (minimum): `problems`, `problem_comments`, `problem_supports`, `problem_status_history`, problem↔quest links; indexes by Zone/status/date; cursor pagination.
- [ ] Tests: unit state/permission/unsafe-content validation; integration audit history/links; E2E submit → support/comment → leader converts to quest; IDOR between Zones; rate limit tests.

**3.2 Quests and teams** (FR-QUEST-01–03, 05–09, 12; FR-TEAM-01–07)

- [ ] One-time quests only in the pilot; keep `quest_instances` separate from quest templates so recurring schedules can be added in Release 2 without migration pain. A quest belongs to one Zone (cross-Zone quests are Release 3). Implement types (Invent, Explore, Impact, Experiment, Mystery), formats (individual/team/either) and modes (online/offline/hybrid).
- [ ] Quest fields: title, goal, brief, category, difficulty, rules, eligibility, capacity, required skills, deliverables, evidence criteria, start/end dates, submission deadline, review window, voting window, rewards, safety guidance and organizer. Submission/voting deadlines are separate fields and display in the user's timezone.
- [ ] Lifecycle state machine: draft → scheduled/published → open → in progress → submissions closed → review → voting → finalized → archived/cancelled. Enforce legal transitions server-side with role checks and audit; members join/leave before the configured cutoff; teams form within quest rules.
- [ ] Rules and rewards are locked after publication except via a versioned amendment with affected participants notified (visible notice + outbox event). Pause/cancel requires a reason, explicit participant/reward handling and notification.
- [ ] Manual teams only: create team for eligible quest/project with name, purpose, leader, members, roles, skills sought, status; join requests/invitations approved/declined by leader; capacity/membership uniqueness enforced transactionally; optional team roles/tasks. Define leave, ownership transfer and orphaned-team handling. Record each member's declared contribution for team submissions.
- [ ] Data (minimum): `quests`, `quest_instances`, `quest_participants`, `quest_dependencies` (minimal/one-time), versioned amendment storage, `teams`, `team_members`, `team_invitations`, `team_tasks`; unique membership/capacity constraints; indexes for active quests/deadlines/Zone.
- [ ] Tests: unit lifecycle/tie-break-cutoff/permission/eligibility; integration transactions for join/capacity/team membership; E2E create/publish quest → join → create/join team; IDOR and locked-rules tests; timezone deadline display test.

**3.3 Submissions and voting** (FR-SUB-01–07, 10)

- [ ] Participants submit text, images, video links/files, project links and structured evidence against a specific quest instance; uploads use the signed Cloudinary service with type/size/quota validation, opaque IDs and EXIF/GPS stripping. Submission states: draft, submitted, needs-changes, approved, rejected, withdrawn, hidden; only allowed transitions with audit and immutable snapshots/versioning where required.
- [ ] Moderators/organizers can request changes, approve, reject or hide with a reason and audit record; reason is visible where appropriate; author can revise and resubmit per quest rules.
- [ ] Voting configurable per quest: no vote (judge-only), community vote, or hybrid weighted judging; default MVP is community vote after eligibility review. Store eligibility snapshot; voter must be eligible under quest rules; **no self-vote** checked server-side; unique DB constraint on `(quest_instance_id, voter_id)`; one vote per voter per quest instance, changeable until deadline with latest retained and changes auditable.
- [ ] Vote totals are hidden before close unless the quest explicitly chooses transparent live voting. No client-calculated results or trust in vote counts. Community votes are a preference signal, not proof of impact; safety/quality review remains separate. Tie-break policy is locked before quest opens (judge score if any, else earliest final submission).
- [ ] Data (minimum): `quest_submissions`, `submission_assets`, `submission_reviews`, `votes`, `vote_eligibility_snapshots`; indexes/unique constraints from SRS §9.1; rate limits on submissions, reviews and votes.
- [ ] Tests: unit vote eligibility/self-vote/change-window/tie-break/state machine; integration unique vote constraint and review audit; E2E submit evidence → changes requested → approve → vote; hidden-totals and duplicate-vote tests; upload security tests.

**3.4 Results and growth** (FR-SUB-08, 09; FR-GROW-01–08)

- [ ] Implement the SRS §9.2 finalization transaction exactly: lock quest instance, verify state/deadline, freeze eligible submissions/votes, compute result deterministically on the server, insert `quest_results` with unique quest-instance constraint, insert XP ledger entries with deterministic idempotency keys, insert badge awards where criteria met, update lifecycle to finalized, write audit record, enqueue notifications via outbox, and roll back on failure. Retries must not duplicate results, XP or badges.
- [ ] Results include ranking/outcome, explanation, judge notes if applicable and reward allocation. Finalized results are immutable except through audited adjustment/reversal transactions with a reason; no silent admin rewrite.
- [ ] XP is an immutable ledger with source, reason, amount, actor/system and unique idempotency key. Award only for approved quest completion, reviewed contribution, helpful collaboration, learning demonstration and verified event participation; never for raw likes, spam, self-votes, repeated low-effort posts or purchases. Enforce amount bounds.
- [ ] Badges have versioned criteria, evidence requirements and award history. Portfolio entries link to quest/project evidence and state the individual's contribution. Leaderboards (personal, Zone, team, seasonal) derive from verified contribution/XP ledger or refreshable snapshots — never only votes/volume; derived snapshots are not the source of truth.
- [ ] Rewards in MVP are non-cash digital recognition only. Do not implement cash payouts; physical/sponsor prizes require named provider, confirmed terms and fulfillment tracking before any implementation.
- [ ] Data (minimum): `quest_results`, `result_adjustments`, `xp_transactions`, `badges`, `badge_awards`, `portfolio_items`, leaderboard snapshots; unique idempotency keys and constraints; indexes for ledgers/history.
- [ ] Tests: unit deterministic winner/tie-break/XP idempotency/eligibility; integration finalization transaction rollback and concurrency; **run finalization twice and assert zero duplicate results/XP/badges**; E2E result explanation/portfolio/XP source visibility; audit/adjustment tests.

**3.5 Gate**

- [ ] All 3.1–3.4 boxes are true and verified; no open security/privacy blockers.
- [ ] E2E full loop passes: problem → quest → team → submit → review → vote → result → XP.
- [ ] Running finalization twice awards nothing twice; concurrency and rollback tests pass (SRS acceptance criteria 4–8).
- [ ] MVP acceptance criteria **4, 5, 6, 7 and 8** pass (SRS 17.2): problem→quest conversion; join quest/team and submit evidence; review + eligible voting with no self/duplicate votes; server-side repeatable auditable finalization; XP/badges with visible source.
- [ ] Desktop + mobile + keyboard-only flows pass; `node scripts/testlint.js --e2e` passes; owner review notes applied and recorded in `LOG.md`.

---

## Phase 4 — Trust, communication, focus rooms

**Goal:** the pilot can be moderated safely, users receive durable notifications/email, focus rooms work without media permissions, and users can exercise data/legal rights.

**Preconditions:** Phase 3 gate passed. No direct messages, realtime chat/presence, or audio/video/screen sharing in the pilot (Release 2). Email is transactional only.

**4.1 Moderation and admin** (FR-SAFE-04–12; FR-ADMIN-01–05)

- [ ] Moderators (Zone-scoped) can hide content, warn, remove members and temporarily restrict Zone participation within their scope. Platform moderators/admins can suspend accounts, remove content, restrict discovery and escalate serious safety issues.
- [ ] Admin dashboard: user/Zone/content lookup, report queue, sanctions, appeal queue, audit log and service health. Admin routes require a separate role check and least-privilege access; require MFA where available. Every privileged action is recorded in an **append-only** audit log with actor, target, reason and timestamp; never expose reporter identity to reported users except where legally required.
- [ ] Appeals workflow with a clear route and status. Admin actions must never silently change finalized quest results or reward ledger entries; corrections require reversal/adjustment transactions with audit reasons (ties into Phase 3.4).
- [ ] Safety policy enforcement: show safety guidance before location-based/offline quests and events (centralize FR-SAFE-08 flows); ban prohibited quest types/instructions (trespass, dangerous stunts, unqualified electrical/structural repairs, harassment, stalking, weapon use, unauthorized public-infrastructure modification); enforce 18+ eligibility; show the emergency disclaimer ("Zonbify is not an emergency service; contact local emergency services for immediate danger"); publish/check policy links (publish legal pages in 4.4). Prioritize reports involving threats, stalking, doxxing, sexual harassment, minors, self-harm or imminent danger.
- [ ] Admin configuration: categories, badge definitions (with versioning), quest templates, feature flags and global announcement banners. Spam/abuse metrics and rate-limit events visible to admins.
- [ ] Data (minimum): extend Phase 2 `reports` into `moderation_cases`, `moderation_actions`, `appeals`, plus append-only `audit_logs` usage; indexes for queue/status/date; restrict case data access.
- [ ] Tests: unit moderation/admin role matrix and sanction scope; integration append-only audit and appeal workflow; E2E report → moderator action → audit history; IDOR and privilege-escalation tests; admin cannot rewrite finalized results; 18+/prohibited-activity/safety-guidance tests.

**4.2 Communication** (FR-COMM-01, 03–07)

- [ ] Activity feed prioritizing Zone announcements, events, quest milestones, submissions, project updates and learning achievements; cursor-paginated and authorization-filtered (no private Zone leakage). Zone posts/comments/discussion with rate limits, safe rendering and report controls.
- [ ] Persisted notifications for invites, RSVP changes, quest deadlines, team activity, review requests, results, room invitations and moderation actions. PostgreSQL is the source of truth; realtime delivery is an enhancement, not required. Preferences for in-app and email notifications; read/unread lifecycle via `/api/v1/notifications`.
- [ ] Transactional email only via Resend (`src/lib/email`), processed from `job_outbox` with retries/idempotency; never send inside a DB transaction; respect quotas and handle missing/failed provider gracefully. No marketing email.
- [ ] Direct messaging remains **deferred** (FR-COMM-02) until reporting, blocking, spam limits, retention and moderation workflows are ready. Do not build DMs or realtime chat here.
- [ ] Data (minimum): `zone_posts`, `comments`, `notifications`, `notification_preferences`; reuse `job_outbox`; indexes for feed/notifications; safe HTML escaping/sanitization.
- [ ] Tests: unit notification preference/recipient resolution; integration outbox retry/idempotency and provider-failure handling; E2E RSVP/quest event creates notification and marks read; XSS/rate-limit tests; IDOR across private Zones.

**4.3 Focus rooms** (FR-ROOM-01–03, 05, 06, 09)

- [ ] Rooms belong to a Zone, quest, Skill Path or team with owner, access mode, purpose, capacity and schedule; modes: Focus, Study, Build, Workshop. Focus rooms work **without camera or microphone**: shared session goal, server-authoritative Pomodoro/shared timer, participant presence and optional room-scoped text chat.
- [ ] Polling or SSE only for presence/state updates; no LiveKit/WebRTC/audio/video/screen sharing in the pilot (Feature flags stay disabled; managed media is Release 2). Persist room/session/event state in `rooms`, `room_members`, `room_sessions`, `room_events`; presence may be ephemeral.
- [ ] Server-side room access authorization; invite links/tokens unguessable, revocable and time-bounded where appropriate. Host can mute/remove participants, lock the room, end the session and report abuse. No recording.
- [ ] Clear UX for reconnection, network loss, device switching and room closure; rate-limit joins/polls/messages; report/block integrations apply to room chat.
- [ ] Tests: unit access/invite expiry/host-control permissions/timer logic; integration room membership/session persistence; E2E create/join focus room with goal + timer + participant list and no camera/mic permission request; reconnect/closure states; IDOR/muted-or-removed participant tests; keyboard/mobile.

**4.4 Rights and legal** (FR-AUTH-05)

- [ ] Users can export account data (profile, interests/skills, content owned where appropriate, activity/XP history) in a safe machine-readable format with authorization checks and rate limits.
- [ ] Account deletion request workflow handles content ownership, legal retention and anonymization; use audited, idempotent processing (outbox/job) and confirmation flow. Never let a request delete another user's data; define what is anonymized vs removed vs retained for legal/safety reasons.
- [ ] Location reset: users can disable location-based discovery and clear saved location/coarse location preferences.
- [ ] Publish legal pages and links: terms, privacy notice, community guidelines/standards, safety policy/event safety, reporting policy, retention policy and contact/grievance route. Initial pilot is adults-only (18+); review against India's DPDP Act/Rules in force and obtain qualified legal advice before public launch. Do not assume all provisions commence simultaneously.
- [ ] Data (minimum): deletion/export job records, audit entries, notification preferences linkage; soft-delete/anonymization fields where justified.
- [ ] Tests: unit export/deletion authorization and retention rules; integration idempotent deletion/outbox; E2E request export + delete confirmation + location reset; IDOR/cross-user data access tests; legal page accessibility.

**4.5 Gate**

- [ ] All 4.1–4.4 boxes are true and verified; no open security/privacy blockers.
- [ ] MVP acceptance criteria **9 and 10** pass (SRS 17.2): focus room create/join with shared timer/goals without camera/mic permission; block/report with moderation processing and audit history.
- [ ] Appeals, reporter privacy, admin privilege separation and append-only audit tests pass; mobile/desktop/keyboard flows pass; `node scripts/testlint.js --e2e` passes; owner review notes applied and recorded in `LOG.md`.

---

## Phase 5 — Verification, launch and changes

**Goal:** prove the pilot is safe, accessible, performant enough and operable before inviting outside users; then run a small supervised pilot and triage feedback.

**Preconditions:** Phase 4 gate passed. No outside users until this gate passes.

**5.1 Test sweep** (SRS 17.1)

- [ ] Unit, integration, E2E and security sweep across all flows: IDOR, role escalation, CSRF, XSS, SQL injection, rate limits, upload spoofing, private Zone leakage and location inference.
- [ ] Accessibility sweep: keyboard-only, screen-reader labels/focus management, contrast, reduced motion, map list alternative. Resilience sweep: provider timeout, email failure, upload failure, DB unavailable, duplicate webhook, reconnect/retry. Mobile sweep: narrow viewport, touch targets, permission denied, low bandwidth, orientation changes.
- [ ] Coverage is meaningful, not vanity: every gate scenario has evidence; tests run against a safe test database/staging, never production user data. Record exact commands and outcomes in `LOG.md`/`PROGRESS.md`; never claim a check passed unless it was run.

**5.2 Quality**

- [ ] WCAG 2.2 AA on main flows (including keyboard, focus, error announcements and reduced motion).
- [ ] Measure against targets: LCP ≤ 2.5s on representative mid-range mobile/network conditions, API p95 < 500ms for ordinary indexed reads excluding providers, narrow-screen and slow-network behavior acceptable. Inspect slow queries/indexes and N+1 issues; optimize based on measurements.
- [ ] Verify all feeds/maps/discovery/submissions are paginated/bounded, images transformed/lazy-loaded, and private data is never cached across users.

**5.3 Operations** (SRS 18)

- [ ] Separate production secrets and environment from local/preview; OAuth callback URLs, database branch/project, Cloudinary folder/preset and test data isolated. Secrets absent from source, logs and client bundle.
- [ ] Database backup/snapshot plan configured and **restore tested to a separate database**, with documented RPO/RTO appropriate to a small pilot (do not claim enterprise recovery). Export critical config/templates; keep media asset ID process.
- [ ] Monitoring/error tracking (Sentry or equivalent), structured logs without sensitive data, health check, quota alerts (Neon/Cloudinary/Resend/maps) and cost ceilings documented. Rate limits/feature flags verified in production config.
- [ ] Rollback plan for every migration and deployment; migrations are backward-compatible (additive schema first, then code, then cleanup later). Document incident runbook (detect → contain → preserve → resolve → communicate → review) and moderation/support response owner.
- [ ] CI/CD: required checks pass before deploy; preview uses isolated data/secrets; post-deploy smoke test login, profile, Zone discovery, quest read, report action and health endpoint.

**5.4 Pilot**

- [ ] Seed 3–5 Zones with real leaders, activities and quests so discovery is not empty; production clearly distinguishes seeded/demo content from real users. Seed data only in demo/staging as appropriate.
- [ ] Invite 30–50 people; name a moderation/support owner and response workflow before inviting strangers to meet offline; use public/approved venues and group activities for early offline pilots.
- [ ] Track weekly active contributors, report response, retention and north-star metrics; set up a simple feedback channel and weekly review.

**5.5 Gate and changes**

- [ ] All 13 MVP acceptance criteria (SRS 17.2) pass:
  1. New user signs in, completes onboarding and browses public Zones without granting location permission.
  2. User can create a Zone, define visibility/join policy and appoint a moderator.
  3. User can discover nearby Zones and activities via manual city or opt-in one-shot geolocation; map/list view available.
  4. Member can propose a problem; leader can convert it into a quest with rules, dates and rewards.
  5. Member can join a quest, create/join a team where allowed and submit evidence.
  6. Moderator can review a submission; eligible members can vote without self-voting or duplicate votes.
  7. Quest finalization is server-side, repeatable without duplicate results/XP, and generates an auditable result.
  8. User can earn XP and badges from defined actions and see the source in activity history.
  9. Member can create/join a focus room with shared timer/goals without camera/microphone permission.
  10. User can block/report another user and moderators can process a report with audit history.
  11. Exact user location is never exposed in public profile, discovery result or map response.
  12. All primary flows work on mobile and desktop; errors, empty states and permission denials are handled.
  13. Production secrets are not present in source control or client bundle; backup and restore test is documented.
- [ ] Production launch gate (SRS 18.5) passes: domain/HTTPS/OAuth production callbacks verified; legal/safety/contact pages published; age and location privacy tested; role/access-control tests pass; upload/media privacy tested; backup/restore completed; monitoring/alerts/rate limits/quotas configured; moderation owner and response plan identified; seed Zones/leaders/events/quests active; known limitations and provider dependencies documented.
- [ ] Pilot feedback triaged into **fix now / backlog / reject** in `LOG.md`; fixes made before expansion; launch decision recorded.

---

## Backlog (after the pilot)

Do not build these in Phases 2–5. Put new out-of-scope ideas here instead of in code.

- **Release 2:** Skill Paths and mentor review (FR-LEARN), realtime chat/presence, study/build rooms improvements, LiveKit audio/video/screen sharing behind a flag, email reminders, activity waitlists, recurring quest instances/schedules, staged quest chains.
- **Release 3:** cross-Zone quests, Impact Chains, skill-based team recommendations, AI quest co-pilot with human approval, Zone Pro, sponsor quests, advanced portfolio/opportunities, seasonal championships, premium features only after validation (no pay-to-win).

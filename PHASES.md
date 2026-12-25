# Zonbify build plan — master prompt for every phase

This file is the build plan and operating prompt for everyone implementing Zonbify, human or agent. Phases 1–4 build the pilot (Software Requirements Specification Releases 0–1). Phase 5 verifies, launches and handles changes. Every phase has 4 build steps and a step 5 gate.

**Rule:** tick `[x]` only when the work is built **and verified**. No outside users before Phase 5 passes.

---

## How to use this file (start here every session)

1. Read `AGENTS.md`, then `PROGRESS.md`, then this file (`PHASES.md`), then `LOG.md`, in that order.
2. In `LOG.md`, resume the current `[*]` task. If none is marked, mark the first `[ ]` task `[*]` before starting it.
3. Read the matching skill (`skills/`) and only the `docs/` sections needed for the step. Search `docs/SRS.md` by requirement identifier; do not load the whole Software Requirements Specification into context.
4. State a short plan (a few lines) before writing code.
5. Work on one step at a time, in order. Never skip an open gate. Never start a later phase while a gate is open.
6. Finish a step only when its Definition of Done below is true. Then tick its boxes here, update `PROGRESS.md`, and record what changed, what was verified, what was not verified, and the exact next action in `LOG.md`.
7. If you stop, fail or run out of context: leave the exact next action in `LOG.md` so the next person can continue without guessing.
8. Ask the owner before: destructive migrations, deleting data, changing authentication/permission rules, adding paid services, deploying to production, pushing, or starting a final commit chain. Commit messages are one simple line only; never add a body, footer, emojis or artificial intelligence/tool mentions.

### Priority when documents disagree

`docs/DECISIONS.md` > `docs/SRS.md` > other `docs/` > `PHASES.md` wording. Never guess silently: report the conflict and follow the higher-priority document.

### Non-negotiable engineering rules

- Modular monolith: Next.js App Router, TypeScript strict, one PostgreSQL database. No microservices at launch.
- **No Tailwind.** Vanilla Cascading Style Sheets split under `styles/css/` (`tokens`, `base`, `layout`, `responsive`, `components/*`, `pages/*`), imported from `src/app/globals.css`. No raw hex values in TypeScript component files.
- **No Prisma or object-relational mapping.** Parameterized Structured Query Language only; only `src/lib/db` and module repositories touch the database. `node-pg-migrate` for migrations with Structured Query Language mirrored under `db/migrations/` and the `db/*.db` scripts.
- Business logic lives in `src/modules/*`; route handlers and server actions are thin adapters. Components do not contain domain logic.
- Authorization is checked **server-side on every protected read and write**. Never trust client-sent user identifiers, roles, capacities, vote counts, experience point amounts or rewards.
- Validate every request with Zod on the server. Client validation is for usability only.
- Rate limits on login/callback, username changes, Zone creation, invites, comments, reports, votes, uploads, geocoding, game sessions and game score submissions, using the existing PostgreSQL rate limiter (`src/lib/rate-limit`) unless a managed free-tier service is approved.
- Security baseline: Insecure Direct Object Reference protection, role-escalation tests, Cross-Site Request Forgery-safe writes/Origin checks where appropriate, Cross-Site Scripting escaping, upload allowlists + signature/decoded-type validation, security headers, no secrets in logs/client bundles/error messages.
- Privacy baseline: location is optional and revocable; one-shot geolocation only; no background/continuous tracking; store coarse area/geohash/rounded coordinates; **never expose exact user location** in profiles, discovery results, map responses or error messages. Venue exactness is access-controlled.
- Uploads: signed direct-to-Cloudinary uploads. Server verifies user, parent resource and upload intent before signing; validate real file type and size; opaque asset identifiers; never trust client public identifiers/folder paths; strip Exchangeable Image File Format/Global Positioning System metadata from public images; enforce quotas; no executables/archives/office documents in the Minimum Viable Product.
- Use transactions for capacity/join/leave races, voting, finalization, experience point awards and any invariant that can race. Use the `job_outbox` for notifications/email/provider side effects; never send email inside a critical database transaction.
- All lists/feeds/maps must be bounded, indexed and cursor-paginated. Validate viewport/bounds/radius inputs. No unbounded queries and no returning the entire user base.
- Use shared user interface states: `LoadingState` (centered Diamond pixel loader), `EmptyState`, `ErrorState`, `DeniedState`, `OfflineBanner`. Anything belonging to a later phase renders `PlannedCard` saying **"Planned in Phase N"** (use "Planned after Phase 5" for Release 2 learning features).
- Accessibility target: Web Content Accessibility Guidelines 2.2 Level Double-A on primary flows; keyboard-only works; logical focus order; visible focus; errors associated with inputs; map has an equal list alternative; never rely on color alone; respect `prefers-reduced-motion`.
- Environment: only `.env` (gitignored) and `.env.example` names; `.env.local` is forbidden. Read environment variables only through `src/lib/env.ts`; never invent environment variable names. Free-tier-only providers.
- Do not add a dependency without saying why. Use existing libraries and patterns.
- Deferred until the plan says so: direct messages, live audio/video/screen sharing, payments, artificial intelligence features, algorithmic matching, realtime chat/presence, recurring quest chains. Do not build them early.
- Keep root clean: app code in `src/`, styles in `styles/css/`, Structured Query Language in `db/`, tests in `tests/`, scripts in `scripts/`, tool configuration files in `configs/`.

### Definition of Done for every build step

A step is done only when all of these are true:

- [ ] Schema/migrations (if any) exist with keys, unique/check constraints, foreign keys, deletion policy and indexes; Structured Query Language is mirrored in `db/` and `db/migrations/`; no destructive migration without approval.
- [ ] Domain service + Zod schema + repository implemented in `src/modules/*`; route handlers/server actions thin; authorization matrix checked server-side for every role (owner/leader/moderator/member/stranger/admin).
- [ ] Rate limits, audit records for privileged actions, outbox events and transactions added where the step requires them.
- [ ] User interface completes the user journey on desktop and mobile with keyboard-only operation, shared loading/empty/error/denied states, and no horizontal overflow.
- [ ] Build check: the step works by hand while building, including permissions, unsafe states and private data. Automated unit, integration, end-to-end and security tests are **not** required per step; they are all consolidated in **Phase 6** (owner decision 2026-12-23).
- [ ] Security/privacy rules for the step are enforced server-side while building: Insecure Direct Object Reference, role escalation, private-resource leakage, location precision, Cross-Site Scripting, Cross-Site Request Forgery, rate limits.
- [ ] `npm run build` passes; browser console has no errors; manual visual check completed.
- [ ] `LOG.md`, `PROGRESS.md` and the boxes in this file are updated; session notes say what changed, what was verified, what was not verified and the exact next action.
- [ ] Commits (only after owner approval for a final chain): meaningful single-line conventional commits, no unrelated files/secrets.

### Cross-phase conventions

- **Modules** (extend as needed): `zones`, `discovery`, `activities`, `problems`, `quests`, `teams`, `submissions`, `voting`, `rewards`, `moderation`, `notifications`, `games` (quest games), `learning` (later release), plus shared `src/lib/storage`, `src/lib/email`, `src/lib/observability`.
- **Routes:** app pages stay inside the existing shell routes (`/zones`, `/radar`, `/activities`, `/quests`, `/games`, `/inbox`, `/settings`, `/profile` + detail routes). Application Programming Interface endpoints are versioned under `/api/v1`. Route handlers and server actions call domain services only.
- **Database:** universally unique identifier primary keys, `timestamptz` instants, explicit timezone identifiers for event display, `created_at`/`updated_at`, soft deletion only where justified. Re-read `docs/SRS.md` §9.1 for the constraints/indexes that apply.
- **Testing:** deferred to **Phase 6** only. Build phases focus on implementation and manual checks; add a small regression test only when a real bug needs one.
- **Feature flags:** keep expensive/incomplete modules disabled via existing flags (`FEATURE_REALTIME_CHAT`, `FEATURE_LIVE_ROOMS`, `FEATURE_PEOPLE_RADAR`) and add new names only through `.env.example` + `src/lib/env.ts` + `docs/get_env.md`.
- **Loading / theme:** use the shared `LoadingState`/Diamond loader; the theme toggle lives in the profile page header per owner decision.

---

## Phase 1 — Foundation (complete)

**1.1 Scaffold**

- [x] Next.js app around the existing `package.json` (do not overwrite kit files); strict TypeScript, vanilla Cascading Style Sheets + shadcn-style user interface primitives (Tailwind removed per `docs/DECISIONS.md`)
- [x] Configuration files: eslint, prettier, vitest, playwright, commitlint, husky + lint-staged; continuous integration (lint, typecheck, test, build)
- [x] `src/lib/env`: Zod validation, fail fast

**1.2 Database**

- [x] Neon development + test databases; pooled connection string for the app, direct connection string for migrations
- [x] Migrations: identity tables, `audit_logs`, `job_outbox`, `rate_limits`; seed script (Structured Query Language files written/mirrored; live Neon verified: 11 tables, 12 indexes, 20 skills)
- [x] Confirm PostGIS; record the result in `docs/DECISIONS.md` (pure PostgreSQL for now, no PostGIS)

**1.3 Authentication and onboarding** (FR-AUTH-01–04, 06, 07)

- [x] Google sign-in via Auth.js database sessions with real provider and secure cookies (verified in the owner's environment)
- [x] Onboarding: display name, unique username, 18+ confirmation, interests, optional skills/city (verified live on desktop + mobile, keyboard-only)
- [x] `src/lib/permissions` policy layer; Postgres rate limiter

**1.4 Shell and profile** (FR-PROF-01–03, 05)

- [x] Design tokens and split Cascading Style Sheets under `styles/css/`, imported in `globals.css`
- [x] Desktop side navigation, mobile bottom navigation, top bar, state components (loading/empty/error/denied/offline), theme toggle on profile header
- [x] Marketing page, profile, public profile, privacy settings, settings, Phase 2+ placeholder cards
- [x] Planned cards for later-phase routes

**1.5 Gate**

- [x] A new user can sign in and onboard on mobile and desktop; keyboard-only works; live Google + Neon verified by owner; build passes
- [x] Owner review notes applied; Phase 1 commit chain completed on `v1`

---

## Phase 2 — Zones and discovery (complete)

**Goal:** members can create and join safe Zones, configure visibility/roles, report/block, discover nearby Zones and activities without exposing exact location, and reserve a place for activities with safe venue handling.

**Status at 2026-12-22 (commit `31a7fbd`):** code is written and the gate below is verified. Historical test results from this check are recorded in `LOG.md`. All automated test suites now live in Phase 6.

- Live Neon has both Phase 2 migrations and all 29 tables (`zones`, `zone_members`, `zone_invites`, `zone_join_requests`, `zone_rules`, `zone_locations`, `reports`, `blocks`, `mutes`, `uploaded_assets`, `user_location_preferences`, `saved_places`, `geocode_cache`, `activities`, `activity_rsvps`, `activity_attendance`, `activity_locations`).
- Still open: no manual desktop/mobile/keyboard review by the owner is recorded, so the owner-review box stays unticked. Session notes are in `LOG.md`.
- Note: commit `31a7fbd` still ships Phase 1-only `db/schema.db`/`db/indexes.db` and no route `loading.tsx`; both are fixed in the working tree and must be committed with this gate.

**Preconditions:** Phase 1 gate passed. Before starting geographic queries, re-check PostGIS availability on the chosen Neon plan. Current decision (`docs/DECISIONS.md`): **pure PostgreSQL, no PostGIS** — do not enable it without owner approval. Use coarse areas/geohash/rounded coordinates and bounded indexed queries until that changes.

**Decisions already made for this phase:** MapTiler tiles + Geoapify geocoding adapters (free plans; only `NEXT_PUBLIC_MAPTILER_KEY`, `GEOCODING_PROVIDER`, `GEOCODING_API_KEY` environment variables), waitlists are deferred (show "full" in pilot), people radar is opt-in and disabled by default, profile "connections" is dropped, and no direct messages/realtime/live media/artificial intelligence/matching is built.

**2.1 Zones** (FR-ZONE-01–08)

- [x] Create, join, leave, mute and report Zones; enforce visibility (public discoverable, unlisted by link, private/invite-only) and join policy (open, request-to-join, invite-only) server-side on every read/write.
- [x] Zone fields: name, slug (unique), purpose, category, description, cover image, visibility, join policy, local/global scope, optional approximate geographic area, rules, owner. Add anti-spam rate limits on creation/invites.
- [x] Roles per Zone: owner, leader, moderator, member. Owners can appoint/remove leaders and moderators, define guidelines and configure member permissions. Role changes are scoped to the Zone and audited.
- [x] Invites and join requests: create/accept/decline/revoke, unguessable tokens where applicable, expiry, rate limits; never let a client choose its own role or bypass invite-only/private rules.
- [x] Ownership transfer, archive and deletion require explicit confirmation and must resolve active events, prizes and participant records first. No silent hard-delete; use archive/soft-delete where required and preserve audit.
- [x] Zone page shows clear purpose, active opportunities, rules, leaders, member count and recent meaningful activity. Replace the `/zones` PlannedCard with the real list/create flow while leaving non-Phase-2 surfaces as PlannedCards.
- [x] Data (minimum): `zones`, `zone_members`, `zone_invites`, `zone_rules` and role/join-request storage as needed; unique `(zone_id, user_id)` membership; indexes for active/public discovery and slug lookup; cursor pagination.

**2.2 Safety basics** (FR-SAFE-01–03)

- [x] Report profiles and Zones (and Phase-2 content such as activities/comments) with reason, optional evidence and target type; store reports safely, hide reporter identity from reported users, and add rate limits. Full moderation queue/sanctions/appeals/admin tools belong to Phase 4.1 — build only the intake and minimal status needed here.
- [x] Block another user: server-side checks prevent blocked users from initiating contact or seeing private profile/activity information where technically feasible; handle existing relationships/reservations and make block/unblock immediate. Mute Zones and hide content categories.
- [x] Shared signed Cloudinary upload service (`src/lib/storage/`): server verifies user, parent resource and upload intent before signing; allowlist image/video types required by the product; validate file size/dimensions/duration; opaque asset identifiers; per-user quotas; strip Exchangeable Image File Format/Global Positioning System metadata from public images; never trust client public identifiers or folder paths. Use it for Zone cover images and profile media needed by this phase; submission evidence comes in Phase 3.
- [x] Enforce required safety notes/guidance entry points on Zone rules; prohibit instructions encouraging trespassing, unsafe repairs, harassment, vigilantism or unapproved public-infrastructure changes in Zone/problem content paths available in this phase.
- [x] Data (minimum): `reports`, `blocks`, `mutes` (or equivalent hide-category preferences) with indexes; link uploaded asset identifiers to authorized owners/parent resources. Do not build Phase 4's full `moderation_cases`/`actions`/`appeals` workflow beyond what intake needs.

**2.3 Zone Radar** (FR-GEO-01–10)

- [x] Manual city/area selection works first and requires no browser permission. Optional one-shot geolocation only after explaining the benefit; do not persist exact coordinates; offer clear "use my location once" and fallback when permission is denied. No continuous/background tracking.
- [x] Store only minimum precision: city/area or geohash/coarse rounded coordinates in `user_location_preferences` and coarse `zone_locations`/`activity_locations`/`saved_places`; never return exact user coordinates in any response. Users can disable location discovery and clear saved location; people layer disabled by default and requires explicit opt-in.
- [x] Radar supports map and **equal list** views, radius filters, categories, date filters, online/offline/hybrid and accessibility filters. Map layers: Zones, activities/quests; people only when flag/opt-in allows. Leaflet + MapTiler tiles (`src/lib/maps/config.ts`), Geoapify geocoding adapter with timeout/fallback, city caching and geocoding rate limits; never call public Nominatim at volume.
- [x] Bounded, indexed, rate-limited discovery queries: validate latitude/longitude/radius/bounds, limit page size with cursor pagination, exclude private/unlisted Zones unless authorized, and never return the entire user base from a map viewport query. Re-check the no-PostGIS decision before writing spatial Structured Query Language; if staying pure PostgreSQL, add appropriate B-tree/partial indexes and query by coarse area/geohash prefix or bounded box.
- [x] Distance bands or rounded distances only; venue exactness remains access-controlled per activity rules. Empty/no-location states explain how to widen radius or choose a city.
- [x] Data (minimum): discovery/location tables from Software Requirements Specification §9 (`user_location_preferences`, `zone_locations`, `activity_locations`, `saved_places`) plus indexes; do not store exact home/work/movement history.

**2.4 Activities** (FR-ACT-01–06)

- [x] Authorized Zone roles create activities with title, description, format (online/offline/hybrid), start/end time, timezone, capacity, venue privacy, eligibility, host, safety notes, cancellation policy. Capacity >= 0 and start < end enforced in the database/service.
- [x] Members reserve a place, cancel their reservation and see capacity state. Waitlist is **deferred** per `docs/DECISIONS.md` (show "full" and a clear closed state). Capacity/reservation races are handled in a transaction; unique `(activity_id, user_id)` reservation.
- [x] Organizers check attendance manually; no covert location verification. Activity pages show host, rules, approximate area, participant count and report action. Public pages must not reveal private venue details before the configured access condition; exact venue is exposed only to approved/reserved participants according to organizer settings.
- [x] Support linking an activity to a Zone now; keep nullable link columns for quests/Skill Paths/projects for later phases without building those features. Show organizer safety notes and a basic offline-meetup safety reminder; centralized safety guidance/prohibited-activity screening is completed in Phase 4.1 (FR-SAFE-08/09).
- [x] Data (minimum): `activities`, `activity_rsvps`, `activity_attendance`, coarse `activity_locations`; indexes for status/date/Zone/public discovery; cancellation/idempotency behavior defined.

**2.5 Gate**

- [x] All 2.1–2.4 boxes are true and verified; no open security/privacy blockers.
- [x] Private Zone and private venue rules are enforced across pages, Application Programming Interfaces and error messages; a stranger/blocked/non-member cannot read private details.
- [x] Location is never exact in any public profile, discovery result, map response or activity response; manual location works and permission denial does not block the app.
- [x] Minimum Viable Product acceptance criteria **2 and 3** pass (Software Requirements Specification 17.2): create a Zone with visibility/join policy and appoint a moderator; discover nearby Zones/activities via manual city or opt-in one-shot geolocation with map/list available.
- [x] Phase 2 build boxes are true and verified by manual checks while building.
- [x] Owner review notes applied and recorded in `LOG.md`.

---

## Phase 3 — The quest loop (complete)

**Goal:** a problem can become a one-time quest; members form manual teams, submit evidence, get reviewed/voted on, and receive an auditable, idempotent result with experience points/badges and portfolio entries.

**Status at 2026-12-23:** all Phase 3 build items are implemented: problem attachments, submission evidence uploads via signed Cloudinary, per-user timezone deadline display, per-quest voting modes (community, judge-only, hybrid), result adjustment user interface with audit history, and finalization rollback/concurrency handling. Tests for every phase now live in Phase 6 (owner decision 2026-12-23). Open item: owner visual review.

**Preconditions:** Phase 2 gate passed. Notifications are not fully built until Phase 4.2: for quest events required now (for example amendments, cancellation), persist the domain notice and an outbox event and show a visible in-app notice on the quest page; do not build the full inbox/preferences/email system yet. No algorithmic team matching, recurring quests, staged chains or Impact Chain user interface in the pilot.

**Decisions already made for this phase:** one-time quests only (keep the `quest_instances` table for future recurring support); one changeable vote per voter per quest instance; vote results keyed by quest instance; tie-break = judge approval order if any, else earliest final submission; default Minimum Viable Product vote mode is community vote after eligibility review; no experience points for raw likes/spam/self-votes/repeated low-effort posts/purchases; rewards are non-cash digital recognition in the Minimum Viable Product.

**3.1 Problem board** (FR-PROB-01–05)

- [x] Zone members submit problems/ideas with title, context, category, desired outcome, optional approximate location area, attachments (reuse signed uploads: `problem_attachment` purpose, `problem_assets` table, member-only upload, maximum 5 images) and safety considerations. Prohibit unsafe instructions (trespass, dangerous stunts, unqualified electrical/structural repairs, harassment, stalking, weapon use, unauthorized public-infrastructure changes).
- [x] Members can comment, support, refine or report proposals; rate limits and report hooks from Phase 2 apply. Comments/attachments are escaped, size/content validated and safe to render.
- [x] Authorized leaders mark proposals under review, accepted, converted to quest, duplicate, deferred or declined **with a reason**. Every status change writes history/audit with actor and timestamp; only authorized Zone roles may transition.
- [x] Conversion creates a linked quest draft (with source link) and preserves history. Keep the data model able to link a proposal to multiple quests, but build only single-problem → quest conversion in the pilot; full Impact Chains are Release 3.
- [x] Data (minimum): `problems`, `problem_comments`, `problem_supports`, `problem_status_history`, `problem_assets`, problem↔quest links; indexes by Zone/status/date; cursor pagination.

**3.2 Quests and teams** (FR-QUEST-01–03, 05–09, 12; FR-TEAM-01–07)

- [x] One-time quests only in the pilot; keep `quest_instances` separate from quest templates so recurring schedules can be added in Release 2 without migration pain. A quest belongs to one Zone (cross-Zone quests are Release 3). Implement types (Invent, Explore, Impact, Experiment, Mystery), formats (individual/team/either) and modes (online/offline/hybrid).
- [x] Quest fields: title, goal, brief, category, difficulty, rules, eligibility, capacity, required skills, deliverables, evidence criteria, start/end dates, submission deadline, review window, voting window, rewards, safety guidance and organizer. Submission/voting deadlines are separate fields and display in the viewer's own browser timezone (`LocalDateTime`).
- [x] Lifecycle state machine: draft → scheduled/published → open → in progress → submissions closed → review → voting → finalized → archived/cancelled. Enforce legal transitions server-side with role checks and audit; members join/leave before the configured cutoff; teams form within quest rules.
- [x] Rules and rewards are locked after publication except via a versioned amendment with affected participants notified (visible notice + outbox event). Pause/cancel requires a reason, explicit participant/reward handling and notification.
- [x] Manual teams only: create team for eligible quest/project with name, purpose, leader, members, roles, skills sought, status; join requests/invitations approved/declined by leader; capacity/membership uniqueness enforced transactionally; optional team roles/tasks. Define leave, ownership transfer and orphaned-team handling. Record each member's declared contribution for team submissions. _(Open join plus leader invitations are built; optional team tasks are not built.)_
- [x] Data (minimum): `quests`, `quest_instances`, `quest_participants`, `quest_dependencies` (minimal/one-time), versioned amendment storage, `teams`, `team_members`, `team_invitations`, `team_tasks`; unique membership/capacity constraints; indexes for active quests/deadlines/Zone.

**3.3 Submissions and voting** (FR-SUB-01–07, 10)

- [x] Participants submit text, images, video links, project links and structured evidence against a specific quest instance; image uploads use the signed Cloudinary service (`submission_evidence` purpose, `submission_assets`, author-only and editable-state checks, type/size/quota validation, opaque identifiers, Exchangeable Image File Format/Global Positioning System metadata stripping). Submission states: draft, submitted, needs-changes, approved, rejected, withdrawn, hidden; only allowed transitions with audit and immutable snapshots/versioning where required.
- [x] Moderators/organizers can request changes, approve, reject or hide with a reason and audit record; reason is visible where appropriate; author can revise and resubmit per quest rules.
- [x] Voting configurable per quest: no vote (judge-only), community vote, or hybrid weighted judging; default Minimum Viable Product is community vote after eligibility review. Choose voting mode when creating a quest; store eligibility snapshot; voter must be eligible under quest rules; **no self-vote** checked server-side; unique database constraint on `(quest_instance_id, voter_id)`; one vote per voter per quest instance, changeable until deadline with latest retained and changes auditable. _(Hybrid uses 60% community vote weight + 40% judge approval order; judge-only ignores votes and orders approved submissions by earliest final submission.)_
- [x] Vote totals are hidden before close unless the quest explicitly chooses transparent live voting. No client-calculated results or trust in vote counts. Community votes are a preference signal, not proof of impact; safety/quality review remains separate. Tie-break policy is locked before quest opens (judge approval order if any, else earliest final submission).
- [x] Data (minimum): `quest_submissions`, `submission_assets`, `submission_reviews`, `votes`, `vote_eligibility_snapshots`, `problem_assets`; indexes/unique constraints from Software Requirements Specification §9.1; rate limits on submissions, reviews and votes.

**3.4 Results and growth** (FR-SUB-08, 09; FR-GROW-01–08)

- [x] Implement the Software Requirements Specification §9.2 finalization transaction exactly: lock quest instance, verify state/deadline, freeze eligible submissions/votes, compute result deterministically on the server, insert `quest_results` with unique quest-instance constraint, insert experience point ledger entries with deterministic idempotency keys, insert badge awards where criteria met, update lifecycle to finalized, write audit record, enqueue notifications via outbox, and roll back on failure. Retries must not duplicate results, experience points or badges.
- [x] Results include ranking/outcome, explanation (per voting mode), judge notes if applicable and reward allocation. Finalized results are immutable except through audited adjustment/reversal transactions with a reason; platform admins can adjust from the quest page with a visible reason and adjustment history.
- [x] Experience points are an immutable ledger with source, reason, amount, actor/system and unique idempotency key. Award only for approved quest completion, reviewed contribution, helpful collaboration, learning demonstration and verified event participation; never for raw likes, spam, self-votes, repeated low-effort posts or purchases. Enforce amount bounds. _(The Minimum Viable Product awards approved quest completion; other allowed source types are in the schema but not wired yet.)_
- [x] Badges have versioned criteria, evidence requirements and award history. Portfolio entries link to quest/project evidence and state the individual's contribution. Leaderboards (personal, Zone, team, seasonal) derive from verified contribution/experience point ledger or refreshable snapshots — never only votes/volume; derived snapshots are not the source of truth. _(Seeded `quest_completed` badge, portfolio entries and a Zone leaderboard snapshot from the experience point ledger are built.)_
- [x] Rewards in the Minimum Viable Product are non-cash digital recognition only. Do not implement cash payouts; physical/sponsor prizes require named provider, confirmed terms and fulfillment tracking before any implementation.
- [x] Data (minimum): `quest_results`, `result_adjustments`, `xp_transactions`, `badges`, `badge_awards`, `portfolio_items`, leaderboard snapshots; unique idempotency keys and constraints; indexes for ledgers/history.

**3.5 Gate**

- [x] All 3.1–3.4 build boxes are true and verified by manual checks and focused checks run while building.
- [x] Quest loop works end to end: problem → quest → team → submit → review → vote → result → experience points. _(Verified earlier on desktop + mobile; keyboard-only and timezone checks are in Phase 6.)_
- [x] Finalization is transactional and idempotent: rollback on failure, safe under concurrent calls, and running twice awards nothing twice.
- [x] Minimum Viable Product acceptance criteria **4, 5, 6, 7 and 8** (Software Requirements Specification 17.2) are implemented: problem→quest conversion; join quest/team and submit evidence; review + eligible voting with no self/duplicate votes; server-side repeatable auditable finalization; experience points/badges with visible source.
- [x] Owner visual review notes applied and recorded in `LOG.md`. (All automated flows and keyboard/timezone checks move to Phase 6.)

---

## Phase 4 — Trust, communication, quest games (complete)

**Goal:** the pilot can be moderated safely, users receive durable notifications/email, platform admins can add small single-player quest games and community admins create game events around them, and users can exercise data/legal rights.

**Preconditions:** Phase 3 gate passed. No direct messages, realtime chat/presence, or audio/video/screen sharing in the pilot (Release 2). Email is transactional only. Focus rooms are dropped from the pilot (owner decision 2026-12-23) and replaced by admin-managed single-player quest games; this supersedes the former focus-room requirements (the conflict is recorded in `docs/DECISIONS.md` and the Software Requirements Specification). Build steps are verified by build + manual checks only; all automated tests live in Phase 6.

**Decisions already made for this phase (quest games):** games are small single-player casual games (2048, tic-tac-toe, sliding puzzle, memory match and similar) built in-app with vanilla TypeScript/Cascading Style Sheets — no third-party game embeds or external scripts; platform admins curate the game catalog and Zone admins/leaders create game events for their community; no realtime multiplayer, chat, presence, matchmaking, gambling/paid entry or external game platforms in the pilot; scores are server-verified/validated and standings derive only from verified scores; rewards stay non-cash recognition (ties into Phase 3.4).

**4.1 Moderation and admin** (FR-SAFE-04–12; FR-ADMIN-01–05)

- [x] Moderators (Zone-scoped) can hide content, warn, remove members and temporarily restrict Zone participation within their scope. Platform moderators/admins can suspend accounts, remove content, restrict discovery and escalate serious safety issues.
- [x] Admin dashboard: user/Zone/content lookup, report queue, sanctions, appeal queue, audit log and service health. Admin routes require a separate role check and least-privilege access; require multi-factor authentication where available. Every privileged action is recorded in an **append-only** audit log with actor, target, reason and timestamp; never expose reporter identity to reported users except where legally required.
- [x] Appeals workflow with a clear route and status. Admin actions must never silently change finalized quest results or reward ledger entries; corrections require reversal/adjustment transactions with audit reasons (ties into Phase 3.4).
- [x] Safety policy enforcement: show safety guidance before location-based/offline quests and events (centralize the FR-SAFE-08 flows); ban prohibited quest types/instructions (trespass, dangerous stunts, unqualified electrical/structural repairs, harassment, stalking, weapon use, unauthorized public-infrastructure modification); enforce 18+ eligibility; show the emergency disclaimer ("Zonbify is not an emergency service; contact local emergency services for immediate danger"); publish/check policy links (publish legal pages in 4.4). Prioritize reports involving threats, stalking, doxxing, sexual harassment, minors, self-harm or imminent danger.
- [x] Admin configuration: categories, badge definitions (with versioning), quest templates, feature flags and global announcement banners. Spam/abuse metrics and rate-limit events visible to admins.
- [x] Data (minimum): extend the Phase 2 `reports` into `moderation_cases`, `moderation_actions`, `appeals`, plus append-only `audit_logs` usage; indexes for queue/status/date; restrict case data access.

**4.2 Communication** (FR-COMM-01, 03–07)

- [x] Activity feed prioritizing Zone announcements, events, quest milestones, submissions, project updates and learning achievements; cursor-paginated and authorization-filtered (no private Zone leakage). Zone posts/comments/discussion with rate limits, safe rendering and report controls.
- [x] Persisted notifications for invites, reservation changes, quest deadlines, team activity, review requests, results, game event reminders/results and moderation actions. PostgreSQL is the source of truth; realtime delivery is an enhancement, not required. Preferences for in-app and email notifications; read/unread lifecycle via `/api/v1/notifications`.
- [x] Transactional email only via Resend (`src/lib/email`), processed from `job_outbox` with retries/idempotency; never send inside a database transaction; respect quotas and handle missing/failed provider gracefully. No marketing email.
- [x] Direct messaging remains **deferred** (FR-COMM-02) until reporting, blocking, spam limits, retention and moderation workflows are ready. Do not build direct messages or realtime chat here.
- [x] Data (minimum): `zone_posts`, `comments`, `notifications`, `notification_preferences`; reuse `job_outbox`; indexes for feed/notifications; safe HyperText Markup Language escaping/sanitization.

**4.3 Quest games** (replaces focus rooms; owner decision 2026-12-23)

- [x] Admin game catalog: platform admins add/enable/disable/reorder small single-player quest games with name, slug, description, rules, configuration/difficulty, active flag and audit record. Ship a seed set (2048, tic-tac-toe versus simple artificial intelligence, sliding puzzle, memory match) with deterministic rules; no third-party embeds, external scripts or network calls from the game runtime. Admin routes require a separate admin-role check and least privilege.
- [x] Community game events: Zone admins/leaders (and platform admins) create events for their community with title, description, game, Zone/audience, eligibility, start/end window with explicit timezone, attempt limit, score submission window, tie-break (best score, then earliest submission), non-cash recognition and cancellation policy. Enforce role + Zone scope server-side, with rate limits, audit records, active-game checks and server-enforced windows on both play and submission.
- [x] Server-authoritative sessions and scores: issue a server-created game session with seed/attempt token; validate the run and score server-side (recompute from the move log where deterministic; reject or flag implausible/mismatched scores) with bounded scores, idempotency keys, attempt limits and unique best score per `(game_event_id, user_id)`. Never trust client-sent user identifiers, scores, timestamps or rewards; admin corrections require an audited adjustment with a reason (ties into Phase 3.4).
- [x] Play and results user interface in the existing shell (`/games` + event detail/play routes): game picker, event details and standards, keyboard and touch controls, pause/restart, reduced-motion respect, focus-visible and accessible labels; an in-progress run survives reconnects/network loss without corrupting scores; shared loading/empty/error/denied states; no camera/microphone/location permission prompts.
- [x] Scope guard: single-player only; no live multiplayer/head-to-head, chat, presence, matchmaking, recurring/paid tournaments or cash prizes in the pilot. Focus rooms and live media stay out of scope.
- [x] Data (minimum): `games`, `game_events`, `game_sessions`, `game_scores` (or equivalent) with foreign keys, unique `(game_event_id, user_id)` best-score constraints, bounded score checks, idempotency keys and indexes for active events/leaderboards; audit entries for admin catalog/event changes.

**4.4 Rights and legal** (FR-AUTH-05)

- [x] Users can export account data (profile, interests/skills, content owned where appropriate, activity/experience point history) in a safe machine-readable format with authorization checks and rate limits.
- [x] Account deletion request workflow handles content ownership, legal retention and anonymization; use audited, idempotent processing (outbox/job) and confirmation flow. Never let a request delete another user's data; define what is anonymized versus removed versus retained for legal/safety reasons.
- [x] Location reset: users can disable location-based discovery and clear saved location/coarse location preferences.
- [x] Publish legal pages and links: terms, privacy notice, community guidelines/standards, safety policy/event safety, reporting policy, retention policy and contact/grievance route. Initial pilot is adults-only (18+); review against India's Digital Personal Data Protection Act/Rules in force and obtain qualified legal advice before public launch. Do not assume all provisions commence simultaneously.
- [x] Data (minimum): deletion/export job records, audit entries, notification preferences linkage; soft-delete/anonymization fields where justified.

**4.5 Gate**

- [x] All 4.1–4.4 boxes are true and verified; no open security/privacy blockers.
- [x] Minimum Viable Product acceptance criteria **9 and 10** pass (criterion 9 updated for owner decision 2026-12-23): play an admin-added single-player quest game in a community game event with a server-verified score and auditable event standings; block/report with moderation processing and audit history.
- [x] Desktop and mobile flows work by hand; owner review notes applied and recorded in `LOG.md`. (All automated tests move to Phase 6.)

---

## Phase 5 — Launch readiness and pilot

**Goal:** prepare the pilot for launch: operations, quality targets and a small supervised pilot with feedback triage.

**Preconditions:** Phase 4 build gate passed. Full automated testing happens in Phase 6; launch waits for Phase 6 to pass.

**5.1 Manual launch checks** (Software Requirements Specification 17.1)

- [ ] Manual walkthrough of every main flow on desktop and mobile: sign-in, onboarding, Zones, Radar, activities, quest loop, safety reporting, quest games, settings/rights. Fix blockers found by hand.
- [ ] Resilience by hand: provider timeout, email failure, upload failure, database unavailable, reconnect/retry. Note gaps in `LOG.md`.
- [ ] Record what was checked by hand in `LOG.md`/`PROGRESS.md`; never claim a check passed unless it was run. Automated sweeps are in Phase 6.

**5.2 Quality targets** (to confirm in Phase 6)

- [ ] Web Content Accessibility Guidelines 2.2 Level Double-A on main flows (keyboard, focus, error announcements, reduced motion).
- [ ] Largest Contentful Paint of 2.5 seconds or less on representative mid-range mobile/network conditions, Application Programming Interface 95th-percentile response time under 500 milliseconds for ordinary indexed reads excluding providers, narrow-screen and slow-network behavior acceptable. Inspect slow queries/indexes and N+1 issues; optimize based on measurements.
- [x] Verify all feeds/maps/discovery/submissions are paginated/bounded, images transformed/lazy-loaded, and private data is never cached across users. Code verified 2026-12-23: cursor pagination or explicit row caps on list queries; transformed Cloudinary URLs; lazy-loaded list/gallery images or sized Next Image; `Cache-Control: private, no-store` on shared API, health and cron responses.

**5.3 Operations** (Software Requirements Specification 18)

- [ ] Separate production secrets and environment from local/preview; Open Authorization callback uniform resource locators, database branch/project, Cloudinary folder/preset and test data isolated. Secrets absent from source, logs and client bundle.
- [ ] Database backup/snapshot plan configured and **restore tested to a separate database**, with documented Recovery Point Objective and Recovery Time Objective appropriate to a small pilot (do not claim enterprise recovery). Export critical configuration/templates; keep the media asset identifier process.
- [ ] Monitoring/error tracking (Sentry or equivalent), structured logs without sensitive data, health check, quota alerts (Neon/Cloudinary/Resend/maps) and cost ceilings documented. Rate limits/feature flags verified in production configuration.
- [ ] Rollback plan for every migration and deployment; migrations are backward-compatible (additive schema first, then code, then cleanup later). Document incident runbook (detect → contain → preserve → resolve → communicate → review) and moderation/support response owner.
- [ ] Continuous integration and continuous delivery: required checks pass before deploy; preview uses isolated data/secrets; post-deploy smoke test login, profile, Zone discovery, quest read, report action and health endpoint.

**5.4 Pilot**

- [ ] Seed 3–5 Zones with real leaders, activities and quests so discovery is not empty; production clearly distinguishes seeded/demo content from real users. Seed data only in demo/staging as appropriate.
- [ ] Invite 30–50 people; name a moderation/support owner and response workflow before inviting strangers to meet offline; use public/approved venues and group activities for early offline pilots.
- [ ] Track weekly active contributors, report response, retention and north-star metrics; set up a simple feedback channel and weekly review.

**5.5 Gate and changes**

- [ ] All 13 Minimum Viable Product acceptance criteria (Software Requirements Specification 17.2) are met (automated proof is in Phase 6):
  1. New user signs in, completes onboarding and browses public Zones without granting location permission.
  2. User can create a Zone, define visibility/join policy and appoint a moderator.
  3. User can discover nearby Zones and activities via manual city or opt-in one-shot geolocation; map/list view available.
  4. Member can propose a problem; leader can convert it into a quest with rules, dates and rewards.
  5. Member can join a quest, create/join a team where allowed and submit evidence.
  6. Moderator can review a submission; eligible members can vote without self-voting or duplicate votes.
  7. Quest finalization is server-side, repeatable without duplicate results/experience points, and generates an auditable result.
  8. User can earn experience points and badges from defined actions and see the source in activity history.
  9. Member can play an admin-added single-player quest game in a community event, with a server-verified score and event standings (replaces focus rooms, owner decision 2026-12-23).
  10. User can block/report another user and moderators can process a report with audit history.
  11. Exact user location is never exposed in public profile, discovery result or map response.
  12. All primary flows work on mobile and desktop; errors, empty states and permission denials are handled.
  13. Production secrets are not present in source control or client bundle; backup and restore test is documented.
- [ ] Production launch gate (Software Requirements Specification 18.5) passes: domain/Hypertext Transfer Protocol Secure/Open Authorization production callbacks verified; legal/safety/contact pages published; age and location privacy checked; role/access-control checked; upload/media privacy checked; backup/restore completed; monitoring/alerts/rate limits/quotas configured; moderation owner and response plan identified; seed Zones/leaders/events/quests active; known limitations and provider dependencies documented.
- [ ] Pilot feedback triaged into **fix now / backlog / reject** in `LOG.md`; fixes made before expansion; launch decision recorded.

---

## Phase 6 — Testing (all tests live here)

**Goal:** run the full automated test and security sweep once the product is built. Do not spend build time on test suites in Phases 1–5.

**Preconditions:** Phases 1–5 builds are done. Use only a safe test database/staging, never production user data.

**6.1 Suite and security**

- [ ] Unit tests for risky domain logic: permissions, roles, visibility/join policies, state machines, calculations, tie-breaks, experience point idempotency, upload policy, privacy and validation.
- [ ] Integration tests for database constraints and transactions: Zone membership/roles, uploads/attachments and quotas, quest loop, team capacity, voting uniqueness and review audit, finalization rollback and concurrency, notifications/outbox, deletion/export.
- [ ] Security sweep across all flows: Insecure Direct Object Reference, role escalation, Cross-Site Request Forgery, Cross-Site Scripting, Structured Query Language injection, rate limits, upload spoofing/Exchangeable Image File Format location, private Zone and private venue leakage, location inference, admin cannot rewrite finalized results.
- [ ] End-to-end critical journeys on desktop and mobile: onboarding, Zone create/join/moderation, Radar discovery, activity reservation/attendance, full quest loop (problem → quest → team → submit → review → vote → result → experience points), reports/blocks, admin quest game event + play + verified score.

**6.2 Accessibility, resilience and quality**

- [ ] Keyboard-only flows, screen-reader labels/focus management, contrast, reduced motion, map list alternative; legal pages accessibility.
- [ ] Resilience: provider timeout, email failure, upload failure, database unavailable, duplicate webhook, reconnect/retry.
- [ ] Mobile sweep: narrow viewport, touch targets, permission denied, low bandwidth, orientation changes; no horizontal overflow.
- [ ] Verify Web Content Accessibility Guidelines 2.2 Level Double-A on main flows and measure Largest Contentful Paint/Application Programming Interface 95th-percentile targets from Phase 5.2; fix measured issues.
- [ ] Coverage is meaningful, not vanity: every gate scenario has evidence; record exact commands and outcomes in `LOG.md`/`PROGRESS.md`; never claim a check passed unless it was run.

**6.3 Gate**

- [ ] `node scripts/testlint.js --e2e` passes (lint, typecheck, unit, build, end-to-end) for all phase specs.
- [ ] All 13 Minimum Viable Product acceptance criteria (Software Requirements Specification 17.2) pass end to end.
- [ ] No open security/privacy blockers; owner review notes applied and recorded in `LOG.md`.

---

## Backlog (after the pilot)

Do not build these in Phases 2–5. Put new out-of-scope ideas here instead of in code.

- **Release 2:** Skill Paths and mentor review (FR-LEARN), realtime chat/presence, LiveKit audio/video/screen sharing behind a flag, email reminders, activity waitlists, recurring quest instances/schedules, staged quest chains, multiplayer/head-to-head quest games. (Focus rooms were dropped from the pilot by owner decision 2026-12-23.)
- **Release 3:** cross-Zone quests, Impact Chains, skill-based team recommendations, artificial intelligence quest co-pilot with human approval, Zone Pro, sponsor quests, advanced portfolio/opportunities, seasonal championships, premium features only after validation (no pay-to-win).

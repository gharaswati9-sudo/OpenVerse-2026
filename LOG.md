# LOG.md — shared task and handoff log

Rules for every agent/model/provider:

- `[ ]` todo · `[*]` in progress · `[x]` done.
- Mark `[*]` before starting, `[x]` only after verified. Keep one `[*]` at a time.
- If interrupted, write the exact next action under the `[*]` task and in Session notes.
- Read this file first every session and continue from the current `[*]` or the first `[ ]`.
- Also update `PROGRESS.md` and tick `phases.md`.

## Current focus

- Phase: 1 — Foundation (shared branch `v1`)
- Current task: `1.5 Gate` — owner review, live Neon/Google verification, commit-chain approval

## Phase 1 — Foundation

### 1.1 Scaffold

- [x] Next.js app around existing `package.json`, strict TS, vanilla CSS + shadcn-style UI primitives (Tailwind removed per DECISIONS)
- [x] Configs: eslint, prettier, vitest, playwright, commitlint, husky + lint-staged, CI
- [x] `src/lib/env`: Zod validation, fail fast
- [x] `LOG.md`, `docs/get_env.md`, updated `AGENTS.md` / `DECISIONS.md`

### 1.2 Database

- [ ] `db/schema.db`, `db/indexes.db`, `db/seed.db` (pure PostgreSQL for Neon) + mirrored migrations (written; waiting on owner live run in Neon)
- [ ] Seed: interests/skills reference rows + notes; live Neon run left to owner
- [x] PostGIS confirmed/recorded in DECISIONS (pure PostgreSQL for now, no extension)

### 1.3 Auth and onboarding (FR-AUTH-01–04, 06, 07)

- [ ] Google sign-in via Auth.js (database sessions, real provider, no mock), secure cookies (built; live check pending real creds)
- [ ] Onboarding: display name, unique username, 18+ confirmation, interests, optional skills/city (built; live check pending DB)
- [x] `src/lib/permissions` policy layer with unit tests; Postgres rate limiter

### 1.4 Shell and profile (FR-PROF-01–03, 05)

- [x] Design tokens and split CSS under `styles/css/`, imported in `globals.css`
- [x] Desktop side nav, mobile bottom nav, top bar, state components (loading with PacmanLoader, empty, error, denied, offline)
- [x] Marketing page, profile, public profile, privacy settings, settings, Phase 2+ placeholder cards
- [x] Planned cards for later-phase routes

### 1.5 Gate

- [*] Owner review notes applied — next: owner reviews local app, runs `db/schema.db` → `db/indexes.db` → `db/seed.db` in Neon, sets real Google OAuth creds in `.env`, checks `/signin`, `/onboarding`, `/profile`, `/settings`, `/u/[username]`; then approve the commit chain on `v1`
- [ ] Preview deploy works (owner/CI)
- [ ] Live Google sign-in + Neon run on owner's env

## Session notes

- 2026-12-22: Session started on `v1`; restored `refernce.html`. Owner decisions: reference-first hybrid UI, real Google auth (no mock), gitignored `.env` placeholders (never `.env.local`), pure PostgreSQL SQL files for Neon, ask before final commit chain, keep existing skills + `react-spinners`.
- 2026-12-22: Fixed mobile-only burger showing on desktop public sidebar (CSS specificity) and added menu close behaviors; public + app main now both have left/right ink borders with 16px right gutter and transparent grid background; collapse arrow centered exactly on sidebar border with inward/outward chevrons. Hero now shows only the mascot; logo sticker moved to marketing footer. Marquee fixed to six copies shifting one group (seamless at wide widths); sidebar arrow centered on right border and push verified via Chromium (252→96px). All Phase 1 work committed in a short commit chain on `v1` after owner approval.
- 2026-12-22: Nav/UI polish: Material Symbols inline SVGs (`src/components/layout/MaterialIcon.tsx`), icon-only theme toggle, collapsible desktop sidebar (`AppShell`, `zb_sidebar` cookie) with arrow on right border and animated push of `.app-main`, side ink borders on `.app-main`, centered mobile topbar/bottom nav, outlined "Change your world." text, seamless always-moving marquee. Docs synced (`docs/DECISIONS.md`, `docs/get_env.md`, `docs/SRS.md` §11.2, `PROGRESS.md`).
- 2026-12-22: Owner asked to hardcode the MapTiler tile URL/attribution in code and keep only the key in env; `.env.example` map vars replaced by `NEXT_PUBLIC_MAPTILER_KEY`, config added at `src/lib/maps/config.ts` (+ unit tests), docs updated.
- 2026-12-22: Owner renamed env vars in `.env.example`; code/docs/tests/CI/migrate scripts updated to `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET`, `AUTH_GOOGLE_REDIRECT_URI`, `NEON_DATABASE_URL`, `NEON_DATABASE_URL_UNPOOLED`. Maps switched to free-tier MapTiler tiles and Geoapify geocoding (default `GEOCODING_PROVIDER=geoapify`), recorded in `docs/DECISIONS.md` and `docs/get_env.md`.
- 2026-12-22: Built Phase 1 code: env, DB SQL, users/auth modules, NextAuth config, split vanilla CSS, UI/shell/states, marketing, sign-in, onboarding, home, profile, settings, public profile, placeholders, error/not-found. Added focused unit tests (env, permissions, users schema, username, rate limit) and Playwright smoke tests (not run). `node scripts/testlint.js` passed lint, typecheck, unit (42 tests), build. Not verified: live Neon SQL, live Google sign-in, e2e run. Next action: owner review + provide real env, then ask/commit chain.

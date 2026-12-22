# LOG.md — shared task and handoff log

Rules for every agent/model/provider:

- `[ ]` todo · `[*]` in progress · `[x]` done.
- Mark `[*]` before starting, `[x]` only after verified. Keep one `[*]` at a time.
- If interrupted, write the exact next action under the `[*]` task and in Session notes.
- Read this file first every session and continue from the current `[*]` or the first `[ ]`.
- Also update `PROGRESS.md` and tick `PHASES.md`.

## Current focus

- Phase: 1 — Foundation (shared branch `v1`)
- Current task: Phase 1 complete - final Phase 1 commit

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

## Session notes

- 2026-12-22: Session started on `v1`; restored `refernce.html`. Owner decisions: reference-first hybrid UI, real Google auth (no mock), gitignored `.env` placeholders (never `.env.local`), pure PostgreSQL SQL files for Neon, ask before final commit chain, keep existing skills + `react-spinners`.
- 2026-12-22: Fixed mobile-only burger showing on desktop public sidebar (CSS specificity) and added menu close behaviors; public + app main now both have left/right ink borders with 16px right gutter and transparent grid background; collapse arrow centered exactly on sidebar border with inward/outward chevrons. Hero now shows only the mascot; logo sticker moved to marketing footer. Marquee fixed to six copies shifting one group (seamless at wide widths); sidebar arrow centered on right border and push verified via Chromium (252→96px). All Phase 1 work committed in a short commit chain on `v1` after owner approval.
- 2026-12-22: Added global fixed loading overlay with centered animated Diamond pixel loader and dimmed backdrop (`LoadingState`, `Diamond`, root + nested `loading.tsx`, onboarding pending uses Diamond); fixed pixel animation so it is visible from the first frame; hardened Neon pool timeout/keepalive/error handling and graceful session lookup (DB verified initialized); moved `ThemeScript` to a server component to remove the inline-script React warning; moved theme toggle to profile header and removed it from sidebar/mobile top bar. Verified loader overlay at 1280x800 centered (640,400), 6+ pixels visible from t=0; desktop/mobile keyboard-only onboarding on live Neon with temp users cleaned up; `node scripts/testlint.js --e2e` passed (47 unit, build, 10 E2E).
- 2026-12-22: Nav/UI polish: Material Symbols inline SVGs (`src/components/layout/MaterialIcon.tsx`), icon-only theme toggle, collapsible desktop sidebar (`AppShell`, `zb_sidebar` cookie) with arrow on right border and animated push of `.app-main`, side ink borders on `.app-main`, centered mobile topbar/bottom nav, outlined "Change your world." text, seamless always-moving marquee. Docs synced (`docs/DECISIONS.md`, `docs/get_env.md`, `docs/SRS.md` §11.2, `PROGRESS.md`).
- 2026-12-22: Owner asked to hardcode the MapTiler tile URL/attribution in code and keep only the key in env; `.env.example` map vars replaced by `NEXT_PUBLIC_MAPTILER_KEY`, config added at `src/lib/maps/config.ts` (+ unit tests), docs updated.
- 2026-12-22: Owner renamed env vars in `.env.example`; code/docs/tests/CI/migrate scripts updated to `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET`, `AUTH_GOOGLE_REDIRECT_URI`, `NEON_DATABASE_URL`, `NEON_DATABASE_URL_UNPOOLED`. Maps switched to free-tier MapTiler tiles and Geoapify geocoding (default `GEOCODING_PROVIDER=geoapify`), recorded in `docs/DECISIONS.md` and `docs/get_env.md`.
- 2026-12-22: Built Phase 1 code (historical note; see later notes for final status): env, DB SQL, users/auth modules, NextAuth config, split vanilla CSS, UI/shell/states, marketing, sign-in, onboarding, home, profile, settings, public profile, placeholders, error/not-found. Added focused unit tests (env, permissions, users schema, username, rate limit) and Playwright smoke tests (not run). `node scripts/testlint.js` passed lint, typecheck, unit (42 tests), build. Not verified: live Neon SQL, live Google sign-in, e2e run. Next action: owner review + provide real env, then ask/commit chain.
- 2026-12-22: Renamed `phases.md` to `PHASES.md` and expanded Phases 2-5 into detailed master-prompt checklists (scope, requirement IDs, decisions, data, security/privacy, tests and gate evidence). Updated references in `AGENTS.md`, `README.md`, `docs/DECISIONS.md`, `LOG.md`, skills. Final Phase 1 commit prepared; not verified locally: remote CI/preview deploy (requires push + Vercel).

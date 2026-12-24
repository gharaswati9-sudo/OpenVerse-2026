# AGENTS.md

Zonbify: a location-aware community platform (Zones → learning → teams → quests → evidence → portfolio).
Solo developer, modular monolith, free-tier-first. Source of truth for requirements: `docs/SRS.md`.
The shared branch is `v1`: different people/agents build different phases on it. Work directly on `v1` unless the owner says otherwise.

## Start of every session (do not skip)

1. Read `PROGRESS.md`, `PHASES.md`, and **`LOG.md`** in that order.
2. In `LOG.md`, the current task is marked `[*]`. Resume there, or take the first `[ ]`. Never restart finished work.
3. Read the matching skill (`SKILLS.md`) and only the `docs/` files that step needs. Do not load all of `docs/SRS.md`; search it by requirement ID.
4. State your plan in a few lines before writing code.

## LOG.md is the shared handoff (mandatory)

- Track every task as `[ ]` todo, `[*]` in progress, `[x]` done. Keep exactly one `[*]` while working.
- Mark a task `[*]` **before** starting it and `[x]` only after it is built and verified.
- If you stop, fail, or run out of context: leave the exact next action in `LOG.md` so any other model/agent/provider can continue from the last point without guessing.
- Record session notes (date, what changed, verified, not verified, next action).
- Also update `PROGRESS.md` and tick `PHASES.md` boxes when done.

## Priority when documents disagree

`docs/DECISIONS.md` > `docs/SRS.md` > other `docs/` > `PHASES.md` wording. Report the conflict; never guess silently.
Visual direction (owner decision): reference-first hybrid using `zonbify-reference/` style (Jacquard 24 + Figtree, grid-paper background, thick ink borders, sticker title, purple/coral/pink/sun accents, dark mode) with Zonbify logo rules and accessible contrast from `DESIGN.md`. See `docs/DECISIONS.md`.

## Stack

Next.js App Router, TypeScript (strict), **vanilla CSS** under `styles/css/` (no Tailwind) + shadcn/ui-style components, React Hook Form + Zod, Auth.js (Google), Neon Postgres with `pg` (**no Prisma/ORM**), node-pg-migrate, Cloudinary, Leaflet, Resend, Vitest, Playwright, `react-spinners`.

## Repo layout (keep root clean)

- Put app code under `src/`, styles under `styles/css/`, SQL under `db/`, tests under `tests/`, helper scripts under `scripts/`.
- Put non-mandatory tool configs under `configs/` (vitest, playwright, commitlint, lint-staged, etc.) and point to them from `package.json` scripts and husky hooks.
- Keep only framework-required files at the root (`package.json`, `next.config.ts`, `tsconfig.json`, dotfiles, and the planning docs). Do not dump new configs, scripts or notes in the root.
- Keep module public entry files (`src/modules/<module>/{service,repository}.ts`) as thin facades when splitting large implementations; put cohesive implementation files in sibling folders and preserve existing public exports and import paths.
- Code quality: oversized modules (>1,000 lines) should be split into cohesive sibling files behind unchanged facade exports; avoid mechanical splits without clear responsibility boundaries.

## Verification pace (manual checks only)

- Build first; do not run lint/typecheck/tests repeatedly after every small edit or waste tokens on endless checks.
- `scripts/testlint.js` is the single manual check runner: `node scripts/testlint.js` (or `npm run verify`) runs lint → typecheck → unit tests → build; add `--e2e` for Playwright and `--only=unit|lint|typecheck|build|e2e` for one check.
- Run it once when a slice/phase is ready (or when a real error needs diagnosing), then fix only real failures.
- Test risky logic (auth/permissions/validation/rate limits) with focused unit tests; do not over-test trivial UI or chase coverage for its own sake.
- Never claim a check passed unless it was actually run.

## Hard rules

- Authorization is checked **server-side on every protected read and write**. Never trust client-sent user IDs, roles or reward values.
- SQL is parameterized. Only `src/lib/db` and module repositories touch the database.
- Business logic lives in `src/modules/*`, not in components or route handlers.
- Never expose exact user location. No background tracking.
- Secrets never go in code, logs, commits or `NEXT_PUBLIC_*`. Never edit `.env*` files that hold real values.
- Deferred until the plan says so: DMs, live video, payments, AI features, algorithmic matching.
- Do not add a dependency without saying why.

## Environment files (strict)

- **`.env.local` is strictly forbidden.** Never create, read, load, reference or commit `.env.local`.
- Use only the variable names already present in `.env.example`. Do not invent new env names.
- Assume every `.env.example` variable name is correct. Read env only through `src/lib/env.ts` (Zod, fail fast).
- A gitignored `.env` (never committed) may hold local placeholders copied from `.env.example` for build/test. Never commit it or put real secrets in it.
- Real Neon/Google test values go in the owner's environment (or Neon connection string they provide); never hardcode them.
- `docs/get_env.md` explains how to obtain each value for free.

## Commits (strict)

- Ask the owner before starting a **final commit chain** for a phase/step; once approved, commit directly on `v1`.
- After each phase/step, split work into **meaningful commits**: usually 3–5, **never more than 7 at once**. Each commit is one real feature, fix or update — not a dump.
- **Commit message = one simple line only.** Example: `feat: add onboarding flow`.
  - Conventional header is fine (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`).
  - **Never** use a body, footer, `Refs:`, `Phase:`, emojis, AI names, `Co-authored-by`, watermarks, AI tags or tool mentions.
- Never commit `.env`, secrets, debug logs or unrelated files. Never `--no-verify`. Never push unless asked. Never rewrite shared `v1` history (no force-push, no reset of others' work).

## CSS and styling (strict)

- Keep styles split by purpose under `styles/css/`:
  `styles/css/tokens.css`, `base.css`, `layout.css`, `responsive.css`,
  `styles/css/components/*.css` (one file per component/group) and
  `styles/css/pages/*.css` (one file per page).
- Every CSS file is imported at the top of `src/app/globals.css` so Next.js loads them all. Do not dump component/page styles into `globals.css` or into TSX.
- No raw hex values in TSX; use tokens/classes. Easy to change one file without hunting.
- **No Tailwind.** Write plain vanilla CSS in the split files; do not re-add Tailwind/PostCSS plugins.
- Reference-first hybrid look: copy/adapt elements from `zonbify-reference/` (grid paper, thick ink borders, sticker bursts, offset shadows, playful type). `zonbify-reference/` is temporary style reference only: never import it at runtime, never ship it, keep it untouched (do not delete it or `refernce.html`) until the owner removes it.

## Phase boundaries and placeholders

- Work one step at a time, in order. Do not start the next phase while a gate is open.
- Do **not** build anything belonging to Phases 2–5 while in Phase 1. Keep code modular and leave room for next phases.
- Anything that belongs to a later phase renders a shared `PlannedCard` saying **"Planned in Phase N"** (N = 2, 3, 4 or 5; use "Planned after Phase 5" for Release 2 learning features).
- Loading states use the shared `LoadingState` component with the centered Diamond pixel loader (`src/components/states/Diamond.tsx`); `react-spinners` remains installed for later use.
- Real DB scripts for Neon live in `db/schema/`, `db/indexes/` and `db/seeds/` (SQL content, run in filename order and then directory order) and historical upgrades live under `db/migrations/`. See `db/README.md`. `db/reset.db` is local-only and gitignored; never point it at Neon or production.

## Following PHASES.md

- A step is done only when its boxes are true and `skills/verify` passes. Then tick boxes and update `PROGRESS.md` + `LOG.md`.
- Out-of-scope ideas go to the Backlog at the bottom of `PHASES.md`, not into code.
- Stop and ask before: destructive migrations, deleting data, changing auth/permission rules, adding paid services, deploying to production, pushing, or starting a commit chain.
- Do not install external agent skills or paid tools without asking; use existing skills in `skills/` and `.agents/skills/`.

## Commands

`npm run dev | build | lint | typecheck | test | test:e2e | verify | migrate:up | migrate:new -- <name>`
`node scripts/testlint.js [--e2e] [--only=lint|typecheck|unit|build|e2e]`

## Behaviour

Be brief. Say what you did, what you verified, and what you did not. Never claim a test passed unless you ran it.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

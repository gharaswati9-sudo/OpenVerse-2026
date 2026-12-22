# AGENTS.md

Zonbify: a location-aware community platform (Zones → learning → teams → quests → evidence → portfolio).
Solo developer, modular monolith, free-tier-first. Source of truth for requirements: `docs/SRS.md`.

## Start of every session
1. Read `PROGRESS.md`, then the current step in `phases.md`.
2. Read the matching skill (`SKILLS.md`) and only the `docs/` files that step needs. Do not load all of `docs/SRS.md`; search it by requirement ID.
3. State your plan in a few lines before writing code.

## Priority when documents disagree
`docs/DECISIONS.md` > `docs/SRS.md` > other `docs/` > `phases.md` wording. Report the conflict; never guess silently.

## Stack
Next.js App Router, TypeScript (strict), Tailwind v4 + shadcn/ui, React Hook Form + Zod, Auth.js (Google), Neon Postgres with `pg` (**no Prisma/ORM**), node-pg-migrate, Cloudinary, Leaflet, Resend, Vitest, Playwright.

## Hard rules
- Authorization is checked **server-side on every protected read and write**. Never trust client-sent user IDs, roles or reward values.
- SQL is parameterized. Only `src/lib/db` and module repositories touch the database.
- Business logic lives in `src/modules/*`, not in components or route handlers.
- Never expose exact user location. No background tracking.
- Secrets never go in code, logs, commits or `NEXT_PUBLIC_*`. Never edit `.env*` files that hold real values.
- Deferred until the plan says so: DMs, live video, payments, AI features, algorithmic matching.
- Do not add a dependency without saying why. Check current docs for library APIs.

## Following phases.md
- Work on **one step at a time**, in order. Do not start the next phase while a gate is open.
- A step is done only when its boxes are true and `skills/verify` passes. Then tick boxes and update `PROGRESS.md` in the same commit.
- Out-of-scope ideas go to the Backlog at the bottom of `phases.md`, not into code.
- Stop and ask before: destructive migrations, deleting data, changing auth/permission rules, adding paid services, deploying to production, pushing.

## Commands
`npm run dev | build | lint | typecheck | test | test:e2e | migrate:up | migrate:new -- <name>`

## Commits
Conventional Commits, small and green. Full rules: `skills/commit-and-pr/SKILL.md`.

## Behaviour
Be brief. Say what you did, what you verified, and what you did not. Never claim a test passed unless you ran it.

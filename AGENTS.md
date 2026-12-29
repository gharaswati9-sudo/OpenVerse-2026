# AGENTS.md

Zonbify is a location-aware community platform. The product direction from 2026-12-29 is to make **finding Zones, creating Zones, and playing community games** the clearest and strongest experiences. Supporting features should help people discover a Zone, join it, take part, and show what they made.

The old phase plan is archived in `legacy_PHASES.md`, `legacy_PROGRESS.md`, `legacy_LOG.md`, and `legacy_AGENTS.md`. These files are historical context only. Do not use their phase gates or old handoff as the active plan. Current direction and task live in `LOG.md`; `PROGRESS.md` is a short status summary. Product constraints remain in `docs/DECISIONS.md` and `docs/SRS.md`, with owner decisions taking priority.

## Working approach

- Work directly on branch `v1`.
- Proceed autonomously in small, coherent slices. Keep the owner updated with concise progress notes while working.
- Start by reading `PROGRESS.md` and `LOG.md`. Resume the active task and preserve any existing user changes.
- Before each code slice, state a brief plan. Read only relevant source, documentation and skills.
- Audit the end-to-end experience for confusion, friction, security gaps, accessibility issues, redundant features and unnecessary technical complexity.
- Keep Zone discovery, Zone creation and Games prominent. Use simple sub-navigation where it makes a section easier to scan. Remove or demote interface elements that do not support the core experience, while preserving user data and meaningful capabilities.
- Make the product easy to explain in a short pitch. Keep claims aligned with what the product currently does. Do not claim traction, partnerships, availability or outcomes without evidence.
- Keep a rolling, prioritized task list in `LOG.md`. Record what changed, what was checked, what remains and the next concrete task in `PROGRESS.md` and `LOG.md`.
- Do not commit or push unless asked. Ask before destructive data or schema changes, auth or permission rule changes, paid services, production deployment, or actions with external effects.

## Product and engineering constraints

- Stack: Next.js App Router, strict TypeScript, vanilla CSS under `styles/css/`, React Hook Form + Zod, Auth.js with Google, Neon Postgres using `pg`, node-pg-migrate, Cloudinary, Leaflet, Resend, Vitest and Playwright.
- Keep business logic in `src/modules/*`; routes and components should remain focused. Only `src/lib/db` and repositories access the database. Parameterize SQL.
- Check authorization server-side on every protected read and write. Never trust client-sent user IDs, roles or reward values.
- Never expose exact user location. Do not add background tracking.
- Keep secrets out of code, logs, commits and `NEXT_PUBLIC_*`. Never read, create or reference `.env.local`. Use only names already in `.env.example` and read runtime environment via `src/lib/env.ts`.
- Do not add dependencies without explaining the need. Keep free-tier-first constraints.
- Keep styles split under `styles/css/`, imported from `src/app/globals.css`. No Tailwind and no raw hex values in TSX.
- Preserve `zonbify-reference/` and `refernce.html` as references. Never import the reference at runtime.
- Use the supplied ShapeGrid background, cream and slate themes, thin borders, compact corners and theme-aware Google Material SVGs. Keep emoji out of application content. Use shared skeletons for route and inline loading.
- Use shared empty, error, denied and offline states. Deferred features should be described in current product language without old phase references.
- Read the relevant installed Next.js guide under `node_modules/next/dist/docs/` before changing Next.js behavior or APIs.

## Verification

- Do not run tests or verification commands unless the owner asks for verification, or a specific check is needed to establish that an implementation works. Never claim checks passed unless run.
- When verification is requested or needed, prefer the project runner `node scripts/testlint.js`, once per coherent slice. Focused commands are available through `--only=lint|typecheck|unit|build|e2e`.
- Report exactly what was changed and verified, plus material limitations.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

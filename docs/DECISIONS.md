# Decisions

## Daily play

Owner approved 20 ranked attempts per player per active game per UTC day. Open one shared daily event when the first player selects ranked play. Practice is unlimited and unranked. Keep manual platform scheduling restricted to admins.

## 2026-12-29 ? Games and Zones

The rolling plan in LOG.md supersedes historical phases. Prioritize finding and creating Zones and playing timed games. Unlisted Zone events appear in game directories only for Zone members and platform admins. Direct event links retain their existing access rules.

## Fixed by the SRS (§19.1)
Responsive web first; local + global Zones; privacy-first location; persistent Zones, time-bound quests/activities; no cash payouts; single-player quest games in the pilot and focus rooms dropped; managed WebRTC only; free core.

## Gaps found in the SRS — proposed answers (owner to confirm)
| # | Issue | Proposed |
|---|---|---|
| 1 | Profile visibility includes "connections" (FR-PROF-02), but no connections feature or table exists | Drop that option in the pilot |
| 2 | Votes and results are unique per *quest*, but recurring quests create instances (FR-QUEST-10) | Key both on quest instance |
| 3 | Waitlist is in FR-ACT-02 but listed under Release 2 | Defer; show "full" in pilot |
| 4 | Recurring and chain schedules (FR-QUEST-04) are required, but recurrence is Release 2 | One-time quests only; keep the instance table |
| 5 | Tie-break policy is required but not defined | Judge score if any, else earliest final submission |
| 6 | One vote or several per quest? | One, changeable until deadline |

## Technical
| Topic | Choice | Note |
|---|---|---|
| Visual direction | Compact interface | December 29 owner update. Use the supplied hexagonal ShapeGrid, cream and slate themes, half-width borders, smaller corners, an 80% type scale and theme-aware Material SVGs. |
| CSS | Vanilla CSS, no Tailwind | Owner decision 22 Dec 2026: Tailwind/PostCSS/tailwind-merge removed. Styles split by purpose under `styles/css/` (`tokens`, `base`, `layout`, `responsive`, `components/*`, `pages/*`) and imported once from `src/app/globals.css`. This supersedes the Tailwind wording in `PHASES.md` 1.1. |
| Verification | Manual `scripts/testlint.js` | Owner decision 22 Dec 2026: `node scripts/testlint.js` (or `npm run verify`) runs lint → typecheck → unit → build, once per slice, instead of repeated checks. Focused unit tests cover env, permissions, schemas, username suggestion, rate limits; E2E smoke covers public pages. |
| Env files | Gitignored `.env` only | `.env.local` is strictly forbidden. Only `.env.example` variable names; local placeholders in `.env`. See `AGENTS.md`. |
| Database / PostGIS | Pure PostgreSQL, no PostGIS yet | Owner decision 22 Dec 2026: Phase 1–2 use pure PostgreSQL on Neon; SQL scripts are split under `db/schema/`, `db/indexes/` and `db/seeds/` (see `db/README.md`). PostGIS is not confirmed on the Neon plan yet and stays unenabled until a geo query needs it (re-check before Phase 2 map queries). |
| Maps / geocoding | MapTiler tiles + Geoapify geocoding, free plans only | Owner decision 22 Dec 2026: free-tier-only constraint. MapTiler tile URL template + attribution are hardcoded in `src/lib/maps/config.ts`; only `NEXT_PUBLIC_MAPTILER_KEY` is env config. Geocoding uses `GEOCODING_PROVIDER=geoapify` / `GEOCODING_API_KEY` (Geoapify free tier). Keep adapters so providers can change; no paid tiers. |
| Env variable names | `.env.example` is the source of truth | Owner changed names 22 Dec 2026: `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET`, `AUTH_GOOGLE_REDIRECT_URI`, `NEON_DATABASE_URL`, `NEON_DATABASE_URL_UNPOOLED`; no old aliases kept in code. |
| UI icons / navigation | Google Material Symbols SVG paths inline, collapsible shell | Owner decision 22 Dec 2026: inline Material Symbols SVGs (no icon font/network) for app, public and theme navigation; theme toggle is icon-only. Desktop sidebar collapses via an arrow on its right border and pushes `.app-main` (state persisted in the `zb_sidebar` cookie); main keeps left/right ink borders. Mobile top bar centers the brand, bottom nav centers icon+label. Marketing hero shows only the mascot; the logo sticker lives in the footer. The public header burger is mobile-only (hidden at desktop widths, closes on route change/Escape/outside click/resize). Public and app main surfaces both have left/right ink borders with a 16px right gutter and keep the ShapeGrid background. |
| Loading | Skeletons | Choose a destination-specific LoadingState in each route. Use transform-based shimmer, respect reduced motion, keep navigation usable and never delay a fast response to display a loader. Prefer Next.js partial prefetch for visible links. |
| Theme toggle placement | Profile page header | Owner decision 22 Dec 2026: after sign-in the icon-only theme toggle sits at the top of the profile page header, not in the desktop sidebar or mobile top bar. |
| Auth.js | `next-auth` 5 beta, pinned | npm "latest" is still v4 (checked 22 Dec 2026); review before launch. Real Google provider only; no mock sign-in. Database sessions via `@auth/pg-adapter`. |
| TypeScript / ESLint | 6.0.x / 9.x | newer majors exist; upgrade once the Next tooling supports them |
| Migrations | node-pg-migrate, SQL files | no ORM; SQL is mirrored in `db/migrations/` and `db/*.db` |
| Phase 4 focus rooms → quest games | **Quest games replace focus rooms** | Owner decision 23 Dec 2026: focus rooms (FR-ROOM) are dropped from the pilot. Platform admins curate small single-player games (2048, tic-tac-toe, sliding puzzle, memory match) and community admins create game events for their Zones. Scores are server-verified, standings derive only from verified scores, rewards stay non-cash recognition; no realtime multiplayer, chat, presence or live media in the pilot. This supersedes the SRS FR-ROOM requirements (SRS §6.11 is now FR-GAME) and updates SRS acceptance criterion 9. |

## Still open
Pilot city/campus · PostGIS on chosen Neon plan · hosting plan terms · moderation owner.

# Zonbify

![Zonbify](public/brand/logo/zonbify-logo-600w.png)

Find a local or online Zone, create a club and run timed game events. Players compete on their own schedule and compare verified scores.

## Run locally

Use Node 22.12 or later and run `npm ci`. Configure a development database and Google sign-in following [environment setup](docs/get_env.md) and [database setup](db/README.md). Run `npm run dev` and open http://localhost:3000.

## Play solo

Open Games and choose Practice or Play ranked. Daily leaderboards reset at midnight UTC. Start up to 20 ranked rounds per game each day. Finish a round and select Submit score to update your verified best. Existing installations with the games schema and active catalog need no additional migration.

## Give a demo

1. From Home, find a Zone by city or search the directory.
2. Create a Zone, set its visibility and share an invite with a demo member.
3. Open Zone games and host a challenge. Choose a window that includes the demo.
4. As a member, open Games, play a round and check the standings.

See the [pitch script](docs/PITCH_SCRIPT.md) for a two-event pilot. Keep demo data separate from production.

## Working on the product

Work on `v1`. Start with [AGENTS.md](AGENTS.md), [progress](PROGRESS.md) and the [rolling plan](LOG.md). Run `npm run verify` for lint, type checking, unit tests and the production build. See [operations](docs/OPERATIONS.md) before release.

## Local development on Windows

Finish dependency installation before starting the development server. If Turbopack repeatedly reports writes in node_modules, stop the dev server, check for a concurrent install or sync job and compare with `npm run dev:webpack`. This uses the same app and leaves the default bundler unchanged.

## Loading and navigation

Next.js prefetches visible navigation links in production. Each main route supplies a loading layout, so a pending request can show the destination before its data arrives. Home streams its feed separately. Discover loads the map when it approaches the viewport and skips it in list mode. The optional browser monitoring code loads separately when configured.

For new screens, pick the closest variant in `src/components/states/LoadingState.tsx` from the route's `loading.tsx`. Use the compact option for inline updates. The animation lives in `styles/css/components/skeleton.css`. Reduced motion keeps the placeholders still.

To check transitions, use a production build, let the navigation prefetch, then throttle a destination request in browser developer tools. Confirm the shapes match the destination, the shimmer moves, and the content replaces it without covering the navigation. Fast responses may skip the placeholder entirely.

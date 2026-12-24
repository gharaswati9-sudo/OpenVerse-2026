# Getting env variables (free tier)

Zonbify is free-tier-first. Use **only** the variable names already in `.env.example`.
Create a local gitignored `.env` for development (`cp .env.example .env`), never `.env.local` and never commit it.
In production (e.g. Vercel) add the same names in the project's Environment Variables panel.

| Variable | Needed in | Free way to get it |
|---|---|---|
| `NODE_ENV` | all | `development` locally; hosting sets `production` automatically. |
| `NEXT_PUBLIC_APP_URL` | Phase 1 | Your public app URL: `http://localhost:3000` locally; your Vercel URL in prod. |
| `APP_URL` | Phase 1 | Same URL, server-side copy. |
| `AUTH_SECRET` | Phase 1 | Generate locally: `npx auth secret` or `openssl rand -base64 32`. Free, no account. |
| `AUTH_GOOGLE_CLIENT_ID` / `AUTH_GOOGLE_CLIENT_SECRET` / `AUTH_GOOGLE_REDIRECT_URI` | Phase 1 | See Google section below. Redirect URI is optional locally (Auth.js can infer it); set it to your callback URL in production. |
| `NEON_DATABASE_URL` | Phase 1 | Neon free tier → pooled connection string. See Neon section. |
| `NEON_DATABASE_URL_UNPOOLED` | Phase 1 | Neon free tier → direct (non-pooled) connection string, same project. |
| `TEST_DATABASE_URL` | Phase 1 (tests) | Neon free tier → create a second branch/database for tests; use its direct URL. |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Phase 2 | Cloudinary free account → Dashboard → API Keys. Free plan includes 25 credits/mo. |
| `RESEND_API_KEY` / `EMAIL_FROM` | Phase 4 | Resend free tier (3,000 emails/mo) → API Keys. `EMAIL_FROM` = verified domain or `onboarding@resend.dev` for tests. |
| `NEXT_PUBLIC_MAPTILER_KEY` | Phase 2 | **MapTiler free tier** (owner choice, free plan): create a MapTiler Cloud project and copy only your key. The tile URL template and attribution `© MapTiler © OpenStreetMap contributors` live in `src/lib/maps/config.ts`. Restrict the key to your domain in MapTiler. See Maps section below. |
| `GEOCODING_PROVIDER` / `GEOCODING_API_KEY` | Phase 2 | **Geoapify free tier** (owner choice, free plan): set `GEOCODING_PROVIDER=geoapify` (also the code default) and your Geoapify API key. Free plan includes 3,000 credits/day; use manual city selection as fallback. |
| `REALTIME_PROVIDER` / `REALTIME_APP_ID` / `REALTIME_API_KEY` / `REALTIME_API_SECRET` | later release | Not needed for the pilot; feature-flagged off. Owner chose **Ably free tier**: `REALTIME_PROVIDER=ably`, app ID → `REALTIME_APP_ID`, key name (`appId.keyId`) → `REALTIME_API_KEY`, key secret → `REALTIME_API_SECRET`. Keep these server-only (never `NEXT_PUBLIC_*`). |
| `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | later release | LiveKit Cloud free tier (build plan) → Project Settings → Keys. Feature-flagged off in pilot. |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` | ops optional | Sentry free developer plan → Project Settings → Client Keys (DSN). One DSN can fill both local values. Server uses `SENTRY_DSN`, browser uses `NEXT_PUBLIC_SENTRY_DSN`; leave empty to disable. See `docs/OPERATIONS.md`. |
| `CRON_SECRET` | ops / outbox | Generate locally: `openssl rand -hex 32`. Free. |
| `WEBHOOK_SIGNING_SECRET` | Phase 4 | Generate locally: `openssl rand -hex 32`. Free. |
| `RATE_LIMIT_BACKEND_URL` | optional | Leave empty: pilot rate limits use Postgres (`rate_limits` table). Only needed if moving to an external store later. |
| `FEATURE_REALTIME_CHAT` / `FEATURE_LIVE_ROOMS` / `FEATURE_PEOPLE_RADAR` | flags | Keep `false` until the matching phase is released. `FEATURE_LIVE_ROOMS` is legacy: focus rooms are dropped (owner decision 2026-12-23); live media remains a later-release item. |

## Google OAuth (free)
1. Go to <https://console.cloud.google.com/> and create a project (free).
2. **APIs & Services → OAuth consent screen**: External, app name "Zonbify", your email. Add test users (your Google account) while in testing. No paid APIs needed.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application**.
4. **Authorized JavaScript origins**: `http://localhost:3000` (and your prod domain later).
5. **Authorized redirect URIs**:
   - Local: `http://localhost:3000/api/auth/callback/google`
   - Prod: `https://your-domain/api/auth/callback/google`
6. Copy the **Client ID** → `AUTH_GOOGLE_CLIENT_ID`, **Client secret** → `AUTH_GOOGLE_CLIENT_SECRET`, and the local callback URL → `AUTH_GOOGLE_REDIRECT_URI` (`http://localhost:3000/api/auth/callback/google`).
7. Scopes: leave only basic `openid email profile` (no Drive/Gmail/Calendar/Contacts). Only use verified provider identity; Auth.js does this by default.

## Neon Postgres (free)
1. Sign up at <https://neon.tech/> (free plan, no card).
2. Create a project (pick the region closest to you). PostgreSQL 16+ is fine. No PostGIS needed for Phase 1.
3. Open **Connect** / Connection Details:
   - Copy the **Pooled connection** string → `NEON_DATABASE_URL` (app runtime).
   - Copy the **Direct connection** string (toggle "Pooled connection" off) → `NEON_DATABASE_URL_UNPOOLED` (migrations/SQL).
4. Optional test database: in Neon, **Branches → Create branch** named `test`; copy its direct URL → `TEST_DATABASE_URL`.
5. Apply the schema SQL files in the Neon SQL Editor **in order**:
   1. every file in `db/schema/` in filename order (`001`–`019`, then `090`–`093`)
   2. every file in `db/indexes/`
   3. every file in `db/seeds/`
   (They are plain SQL. Or use `npm run migrate:up` with `.env` loaded. See `db/README.md`.)
6. URL format: `postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require`.

## MapTiler (free tiles)
1. Sign up at <https://www.maptiler.com/cloud/> (free plan, no card required).
2. Create a project, open **Account → API keys**, copy the default key.
3. Set `NEXT_PUBLIC_MAPTILER_KEY=YOUR_MAPTILER_KEY`. The app builds `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=...` and the attribution `© MapTiler © OpenStreetMap contributors` from `src/lib/maps/config.ts`.
4. Restrict the key to your app domain(s) in MapTiler so the browser-visible key cannot be reused elsewhere.
5. MapTiler free plan has monthly request limits; the map always has an equal list view and results are cached/debounced per the SRS.

## Geoapify (free geocoding)
1. Sign up at <https://www.geoapify.com/> (free plan, no card required).
2. Open **Account → API Keys**, copy your key.
3. Set `GEOCODING_PROVIDER=geoapify` and `GEOCODING_API_KEY=YOUR_GEOAPIFY_KEY`.
4. Free plan includes 3,000 credits/day. Geocode only on explicit, debounced user searches (never bulk or every map pan), and keep manual city/area selection as the fallback.

## Free tier notes
- Neon free: 0.5 GB storage, shared compute, scale-to-zero; direct + pooled URLs.
- Google OAuth: free up to generous quotas; keep test users until launch.
- MapTiler and Geoapify: free plans chosen because the project is free-tier-only. Do not add paid MapTiler/Geoapify features without owner approval.
- Sentry/Resend/Cloudinary/MapTiler/Geoapify/LiveKit all have free plans; none are required to run Phase 1 locally beyond Google + Neon (+ a generated `AUTH_SECRET`).
- Never put server secrets in `NEXT_PUBLIC_*`. Never paste real secrets into issues, commits or logs.

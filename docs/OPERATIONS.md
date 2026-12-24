# Operations and launch runbook

This document covers Phase 5 operational readiness for the Zonbify pilot. The
production and external-account steps are intentionally marked as owner actions;
nothing in this file claims they have been executed. Check items off in
`PHASES.md` only after the owner has run and verified them.

## 1. Environments and secrets

Zonbify uses only the variable names in `.env.example`. `.env.local` is
forbidden. Local development uses a gitignored `.env`; hosted environments use
the provider's environment-variable panel (for example Vercel project settings).

| Setting | Local | Preview / staging | Production |
| --- | --- | --- | --- |
| `.env` / provider env | Gitignored `.env` copied from `.env.example` | Separate preview values | Dedicated production values |
| `AUTH_SECRET` | Local random secret | Separate random secret | Separate random secret; rotate on compromise |
| `AUTH_GOOGLE_CLIENT_ID` / `AUTH_GOOGLE_CLIENT_SECRET` | Local or test OAuth client | Separate preview OAuth client or isolated test client | Dedicated production OAuth client |
| `AUTH_GOOGLE_REDIRECT_URI` | `http://localhost:3000/api/auth/callback/google` | `https://<preview-domain>/api/auth/callback/google` | `https://<production-domain>/api/auth/callback/google` |
| `NEXT_PUBLIC_APP_URL` / `APP_URL` | `http://localhost:3000` | Preview HTTPS URL | Production HTTPS URL |
| `NEON_DATABASE_URL` / `NEON_DATABASE_URL_UNPOOLED` | Local/test database or dev branch | Dedicated preview Neon branch/project | Dedicated production Neon project/branch |
| `TEST_DATABASE_URL` | Separate test branch/database | Test branch only | Leave empty or test branch only; never production |
| Cloudinary variables | Test cloud or empty | Separate preview cloud/account | Production cloud/account |
| `RESEND_API_KEY` / `EMAIL_FROM` | Empty or test sender | Test key/sender | Production verified domain/key |
| `NEXT_PUBLIC_MAPTILER_KEY` | Domain-restricted local key | Preview-domain restricted key | Production-domain restricted key |
| `GEOCODING_PROVIDER` / `GEOCODING_API_KEY` | Free Geoapify key or empty | Preview key | Production key (free plan) |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` | Empty or dev project | Preview project/environment | Production project/environment |
| `CRON_SECRET` | Random local value or empty | Separate random value | Separate random value |
| `WEBHOOK_SIGNING_SECRET` | Random local value or empty | Separate random value | Separate random value |
| `FEATURE_*` | Keep false unless testing locally | Keep false | `FEATURE_REALTIME_CHAT=false`, `FEATURE_LIVE_ROOMS=false` (legacy), `FEATURE_PEOPLE_RADAR=false` |

Rules to verify before launch:

- Google Cloud OAuth has exact authorized origins and callback URLs for local,
  preview and production; only `openid email profile` scopes are requested.
- Preview and production use different Neon branches/projects and different
  Cloudinary clouds (the code chooses `zonbify/...` folders, so separate clouds
  isolate assets). Test data is never copied into production.
- Only browser-safe values use the `NEXT_PUBLIC_` prefix:
  `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_MAPTILER_KEY` (domain restricted) and
  `NEXT_PUBLIC_SENTRY_DSN` (public ingest key). Never prefix database URLs,
  OAuth secrets, Cloudinary secrets, Resend keys, `CRON_SECRET`,
  `WEBHOOK_SIGNING_SECRET` or Sentry server credentials.
- Secrets are absent from source control, logs and the client bundle. Note that
  the local `.env` is gitignored and must never be committed.
- Rotate a secret immediately if exposed, then redeploy all environments that use
  it. Rotating `AUTH_SECRET` invalidates existing sessions.

## 2. Monitoring, health and logs

### Health checks

- `GET /api/v1/health` is public, checks the database with a bounded timeout,
  returns `200` with `{ data: { status: "ok", checks: { database: "ok" }, checkedAt } }` or
  `503` with `status: "degraded"` when the database is unavailable. It sends
  `Cache-Control: private, no-store`.
- `/admin/health` (moderator/admin only) shows database reachability and latency,
  outbox backlog, rate-limit activity, queue/safety counts and configured
  integrations/flags.
- Owner action: configure an external uptime monitor against
  `https://<production-domain>/api/v1/health`, alert on non-200 for 2
  consecutive checks, and record the monitor URL/owner in the launch notes.

### Structured logs

- Server logs are emitted as one JSON line per event by
  `src/lib/observability/logger.ts` (`timestamp`, `level`, `event` plus safe
  fields). Use `logEvent` instead of raw `console.*` in server code.
- `src/lib/observability/scrub.ts` redacts sensitive keys (passwords, tokens,
  cookies, emails, locations, message/body fields, etc.), redacts email/bearer
  patterns in strings and drops error details to error name. Never pass tokens,
  message bodies, exact location, raw request bodies or secrets in log fields.
- Private API responses from the shared `route`/`ok`/`errorResponse` helpers send
  `Cache-Control: private, no-store` so user data is not cached across users.

### Error tracking (Sentry, optional free tier)

Code is wired in `src/instrumentation.ts`, `src/instrumentation-client.ts`,
`src/lib/observability/sentry.ts`, `src/app/error.tsx` and
`src/app/global-error.tsx`.

- Set `SENTRY_DSN` (server) and/or `NEXT_PUBLIC_SENTRY_DSN` (browser) in the
  hosting environment. With no DSN, Sentry is a no-op.
- Privacy defaults: user info, cookies, headers, bodies, query params, database
  query data, queue data, stack-frame variables, LLM/MCP input/output and source
  context are disabled; `beforeSend` scrubs request/user/extra/breadcrumbs/tags
  and exception text; session replay is disabled; console-log capture is not
  installed.
- Trace sample rate is `0.1` in production and `1.0` outside production. Watch the
  free Sentry quota; lower it to `0` or remove the DSN if quota is at risk.
  Server runtime channel injection is disabled because the Next/Turbopack bundle
  omits Sentry's optional server-runtime-injection hook files; error capture is
  unaffected.
- Owner action: create the free Sentry project if using it, set both DSNs per
  environment, trigger one test error in staging and confirm it arrives scrubbed,
  and configure an alert/email for new issues. Source map upload is not
  configured because no org/project/auth-token env names exist in `.env.example`;
  add them only through an owner-approved `.env.example` update if desired.

### Quota alerts and cost ceilings

The pilot budget is **zero cash cost**. Do not enable paid tiers without owner
approval. Providers and free-plan limits change; recheck current terms before
launch.

| Provider | Free-plan watch item | Suggested alert threshold / control |
| --- | --- | --- |
| Neon | Storage, compute hours, egress/transfer; free plan may not include full point-in-time recovery | Alert at 70% and 90% of console usage; keep pooled URL for runtime, direct for migrations; monitor storage growth |
| Cloudinary | Monthly transformation/storage/bandwidth credits (25 credits/month at time of writing) | Alert at 70% of credits; keep upload quotas in `UPLOAD_POLICIES`; purge unneeded assets via owner process |
| Resend | Monthly emails (3,000/month) and daily limit (100/day) | Alert at 70% of daily/monthly quota; transactional email only; outbox limits to 20 emails per run |
| MapTiler | Monthly map tile requests | Alert/domain-restrict key; map has equal list view; avoid map panning bursts |
| Geoapify | Daily geocoding credits (3,000/day at time of writing) | City cache (30 days) and search debounce; manual city selection fallback |
| Vercel | Hobby plan terms, build/deployment limits, function usage | Check commercial-use terms before launch; keep functions light; no paid upgrade without approval |
| Sentry | Monthly errors/traces quota | Sample rate 0.1 in production; alert at 70% quota |

Owner action: enable provider usage/billing notifications where available (with
a $0 spend cap or no payment method), record actual plan limits and alert
destinations in the launch notes, and confirm the app remains inside free tiers.

### Production rate-limit and feature-flag check

- Confirm `FEATURE_REALTIME_CHAT=false`, `FEATURE_LIVE_ROOMS=false` and
  `FEATURE_PEOPLE_RADAR=false` in production `/admin/health` and the environment
  panel.
- Spot-check rate limiting in production using `rate_limit_events` / the admin
  health page (for example repeated report, Zone creation, upload-signing,
  geocoding, login or game-session attempts should return `429` with
  `Retry-After`). Do not lock out real users while testing.
- Confirm `CRON_SECRET` is set if schedules are enabled and that cron endpoints
  reject requests without the secret.

## 3. Backups and recovery

Proposed pilot targets (owner must confirm and record actual Neon capability):

- **RPO:** at most 24 hours if only daily snapshots/branch backups are available;
  at most 15 minutes if point-in-time recovery is available on the chosen plan.
- **RTO:** within 4 hours best effort for a small pilot; this is not an SLA.
- Backups are automated by Neon snapshots/branch backups if included on the
  chosen plan; otherwise export a logical backup on a schedule the owner can
  maintain. Do not claim enterprise recovery.

Critical configuration/template export: export the admin-managed tables
`platform_categories`, `badge_definitions`, `platform_quest_templates`,
`feature_flags`, `announcements` and `games` (plus the migration history) to a
separate owner-controlled file/place, and keep the media asset identifier
process: `uploaded_assets`, `problem_assets`, `submission_assets` and
`zone`/`quest`/`submission` rows hold Cloudinary public IDs. Process:
1. Keep the database backup/export that contains those asset rows.
2. Export Cloudinary assets/metadata from the Cloudinary console or API on a
   schedule or before provider changes.
3. If Cloudinary is discontinued, preserve the asset list and migrate files to a
   replacement provider using the stored opaque IDs/public IDs.

Restore test procedure (owner, on a separate database/branch):

1. Create a new Neon branch/database separate from production.
2. Restore the latest snapshot/backup or load a `pg_dump` into that branch.
3. Apply any missing migrations in order (`db/migrations/`) or `npm run migrate:up`
   against the restore database only.
4. Verify with read-only SQL: migration history, table count, recent row counts
   for `users`, `zones`, `activities`, `quests`, `quest_submissions`,
   `game_scores`, `audit_logs`, `job_outbox`, and the configuration tables above.
5. Point a preview app at the restored branch, sign in with a test account and
   smoke-check profile loading, Zone discovery, a quest read and `/api/v1/health`.
6. Record restore date, backup timestamp, duration, data-loss window and result in
   the launch notes; delete the temporary branch if no longer needed.
7. Never restore over production without explicit owner approval.

## 4. Migrations, deployment and rollback

Existing SQL migrations are in `db/migrations/`. Fresh-install scripts are split
under `db/schema/`, `db/indexes/` and `db/seeds/`; see `db/README.md`.

- **Migration rule:** additive schema first (add nullable columns/tables/indexes
  safely), deploy compatible code, then remove old columns/data in a later
  release. Avoid destructive operations without owner approval. Run migrations
  as a controlled deployment step, never automatically on every request.
- **Deployment order:** backup/snapshot check -> apply migration -> build/deploy
  app -> run smoke checks.
- **App rollback:** promote/rollback to the previous Vercel deployment for the
  same git commit chain. Because migrations are backward-compatible, the previous
  version should continue to work against the additive schema.
- **Migration rollback:** prefer a forward-fix migration. If an emergency data
  rollback is needed, restore a verified snapshot into a new branch, verify it,
  then repoint the app only with owner approval. Do not run destructive down SQL
  on production without explicit approval.
- Each migration should be reviewed for: transaction wrapper, `IF NOT EXISTS`
  idempotency, indexes for new query paths, foreign keys/deletion policy,
  rollback approach and matching updates in the split `db/schema/`, `db/indexes/` and `db/seeds/` files.

## 5. CI/CD and post-deploy smoke

`.github/workflows/ci.yml` runs on pull requests and pushes to `v1`:

1. `npm ci`
2. `npm run lint`
3. `npm run typecheck`
4. `npm run test`
5. `npm run build`

Owner actions for deployment safety:

- Enable branch protection/required status checks for `v1` and connect the
  hosting project so production deploys only from passing checks.
- Configure isolated preview environment variables (Section 1).
- Run `npm run smoke -- https://<environment-domain>` after deployment. The
  script checks `/api/v1/health`, public pages and signed-out redirects for
  protected routes. It exits non-zero on failure.
- Complete the authenticated smoke checks manually after deployment: Google
  login, profile load/update, Zone discovery (manual city and map/list), quest
  read, report submission, moderation/admin health and contact/legal pages.
  Automated checks do not replace the manual login/report actions.

## 6. Incident response runbook

Roles: the owner is the incident lead until a moderation/support owner is named.
Name a moderation/support response owner before inviting external users.

1. **Detect:** monitor alert, `/api/v1/health`/`/admin/health` degradation, user
   report or provider notification. Record time, environment and symptoms.
2. **Contain:** disable the affected feature via existing `FEATURE_*` flags or
   pause cron schedules; restrict/suspend abusive accounts in `/admin/users` and
   `/admin/cases`; for a secret leak rotate the affected credential and redeploy;
   if needed, revoke sessions. Never silently edit finalized quest results/XP
   ledger; use audited adjustments with a reason.
3. **Preserve:** capture minimal relevant logs, request IDs, audit records and
   report/case IDs. Restrict access. Do not copy secrets, message bodies, tokens
   or exact location into incident notes or tickets.
4. **Resolve:** patch code, fix configuration, rotate secrets, restore data from a
   verified backup or remove unsafe content. Confirm health and smoke checks.
5. **Communicate:** notify affected users and regulators where required by law
   or policy; use the published contact/reporting route. Include the emergency
   disclaimer when relevant: "Zonbify is not an emergency service; contact local
   emergency services for immediate danger."
6. **Review:** record cause, impact, timeline, remediation and prevention in
   `LOG.md` within a week; update this runbook and monitoring if needed.

Prioritize reports involving threats, stalking, doxxing, sexual harassment,
minors, self-harm or imminent danger. Use `/admin/cases`, `/admin/reports` and
appeals; preserve reporter privacy.

## 7. Known limitations and provider dependencies

- Free-tier providers can change quotas, pause services or lack SLAs; availability
  is best effort for the pilot. No paid provider or overage upgrade is enabled.
- Neon Postgres with `pg` only; PostGIS is not enabled (coarse areas/rounded
  coordinates and bounded queries only). Recheck before any spatial feature.
- No realtime chat, direct messages, live audio/video/screen sharing, presence,
  matchmaking, payments, algorithmic matching or AI features are in the pilot.
- Email is transactional and optional; missing Resend config causes safe skips.
  The outbox and cron endpoints must be scheduled by the owner if reminders/result
  emails are expected.
- Geocoding depends on Geoapify key/free quota; manual city selection is the
  fallback. Map tiles depend on MapTiler key/free quota; equal list view remains.
- Sentry is optional and no-op without DSN; source maps are not uploaded because
  no org/project/token env variables are configured.
- Auth.js is pinned to the 5 beta line; review before launch. Google OAuth setup
  and callback verification are owner tasks.
- Legal pages are published for the pilot, but India DPDP Act/Rules review and
  qualified legal advice are required before public launch. The pilot is 18+.
- Automated Phase 6 tests and security sweep are not yet complete; Phase 5
  manual checks are not a substitute.

## 8. Owner launch checklist (Phase 5.1, 5.3, 5.4, 5.5)

- [ ] Manual desktop + mobile walkthrough of sign-in, onboarding, Zones, Radar,
  activities, quest loop, safety reporting, quest games and settings/rights.
- [ ] Manual resilience checks: provider timeout, email failure, upload failure,
  database unavailable (health returns 503), reconnect/retry.
- [ ] Phase 5.2 measurements: WCAG 2.2 AA audit, LCP <= 2.5s and API p95 < 500ms
  on representative mobile/network conditions; record evidence.
- [ ] Configure separate preview/production secrets, OAuth callbacks, Neon
  branches and Cloudinary clouds; verify no secrets in source, logs or client
  bundle.
- [ ] Configure Neon backup/snapshot and complete a restore test to a separate
  database; record RPO/RTO, backup timestamp and restore duration.
- [ ] Configure monitoring/uptime checks, Sentry (optional), provider quota
  alerts and $0 cost ceilings; verify rate limits and flags in production.
- [ ] Review rollback plan and migration compatibility for the launch release.
- [ ] Name the moderation/support response owner and confirm the response
  workflow before inviting users.
- [ ] Seed 3-5 Zones with real leaders, activities and quests; mark seeded/demo
  content clearly and keep seed data out of production unless approved.
- [ ] Invite 30-50 pilot participants; use public/approved venues and group
  activities for early offline events.
- [ ] Track weekly active contributors, report response, retention and
  north-star metrics; set up feedback channel and weekly review.
- [ ] Complete the production launch gate (SRS 18.5) and record pilot feedback
  triage decisions (fix now / backlog / reject) in `LOG.md`.

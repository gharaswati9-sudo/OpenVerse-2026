# Architecture

One Next.js App Router app, one Postgres database. No microservices.

```
Browser → Next.js → session → domain service → policy → Postgres / Cloudinary / maps / email
```
## Folders
```
src/app/        (marketing) (auth) (app)/{home,radar,zones,quests,activities,learn,games,inbox,profile,settings}
                api/{auth, v1, webhooks}
src/components/ ui layout maps forms
src/modules/    auth users zones discovery activities problems quests teams submissions voting
                learning games messaging rewards moderation notifications
src/lib/        db env auth permissions rate-limit storage email realtime observability
db/             migrations seeds
tests/          unit integration e2e
```
## Dependency direction
`app → modules (service) → repository → lib/db`. `lib` never imports `modules`. Components never query the database.

## Choices
- **Module layout:** Public `service.ts`/`repository.ts` entry files may be thin re-export facades over cohesive sibling implementation files (for example moderation, games and quests). Callers keep the existing module import paths.
- **Providers behind adapters:** tiles, geocoding, email, storage, realtime.
- **Side effects:** write to `job_outbox` inside the transaction; a worker delivers with retries.
- **Time-based states:** derive quest phase from stored timestamps on read, so correctness does not depend on cron timing. Cron only drains the outbox and sends reminders; check your host plan's cron frequency.
- **Rate limits:** Postgres table first; external store only if measured need.
- **Realtime:** polling/SSE in the pilot. Never keep shared state in process memory.
- **Flags:** `FEATURE_*` env vars gate unfinished or costly modules, checked server-side.

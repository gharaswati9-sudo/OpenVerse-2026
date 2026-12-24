# Zonbify database scripts

Pure PostgreSQL scripts for Zonbify (Phases 1–4). No ORM and no required extensions; `gen_random_uuid()` is built in on the supported PostgreSQL versions.

## Layout

- `schema/` — DDL in dependency order. Run all files in filename order.
- `indexes/` — indexes and partial unique indexes. Run after all schema files.
- `seeds/` — idempotent reference data. Safe to re-run; no fake users.
- `migrations/` — historical, append-only phase migrations. New changes get a new numbered migration file.
- `reset.db` — local-only, gitignored psql entrypoint that drops/recreates `public` and runs every script in order.

## Run order

1. `schema/001_extensions.sql` through `schema/019_rights.sql`
2. `schema/090_functions.sql` through `schema/093_integrity_triggers.sql`
3. Every file in `indexes/`
4. `seeds/reference_data.sql`, `seeds/badges.sql`, `seeds/games.sql`, `seeds/feature_flags.sql`

Each file is wrapped in its own transaction so a failed file does not silently commit half a section.

## Fresh local database

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/reset.db
```

`reset.db` is for local/test databases only. It drops the `public` schema, so never point it at Neon or production.

Without `reset.db`, apply every file with psql:

```bash
for file in db/schema/*.sql db/indexes/*.sql db/seeds/*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file" || exit 1
done
```

## Existing databases

Apply migrations in `db/migrations/` in numeric order; do not edit old migrations to change existing environments. The split `schema/` files represent the current fresh-install shape, while migrations preserve upgrade history. New structural changes are added to both: update the matching split schema/index/seed files and add a forward migration with a rollback section.

## Verification notes

- `db/schema/` is intentionally final-state DDL, so fresh installs and migration upgrades produce the same tables, constraints, functions and triggers.
- `db/indexes/` defines only non-constraint indexes. Unique `PRIMARY KEY`/`UNIQUE` indexes are created inline with their tables.
- Integrity triggers reject a vote on a submission from another quest, a submission referencing a team from another quest, and a game session/score referencing an event from another game.

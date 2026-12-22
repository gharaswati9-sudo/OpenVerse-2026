---
name: database-change
description: Use when adding or altering tables, columns, indexes or constraints.
---

1. `npm run migrate:new -- <name>` (SQL migration). Never edit an applied migration.
2. UUID keys, `timestamptz`, `created_at`/`updated_at`, explicit FK delete behaviour.
3. Put invariants in the database: UNIQUE and CHECK constraints, not only app code.
4. Index foreign keys and filter/sort columns; cursor pagination only.
5. Additive first: add → deploy code → clean up in a later release.
6. Write a down migration or a rollback note; run up, down, up on the test database.
7. Ask before dropping or rewriting data.

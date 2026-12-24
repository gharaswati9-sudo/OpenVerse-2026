# Database audit and refactor

Date: 2026-12-24
Scope: PostgreSQL scripts under `db/` and the schema shape used by Phases 1–4. No application runtime code, auth rules, UI or dependencies were changed.

## Summary

- Split the legacy monolithic scripts into `db/schema/`, `db/indexes/` and `db/seeds/`; added `db/reset.db` for local/test resets and `db/README.md` for run order and safety rules.
- Removed the legacy `db/schema.db`, `db/indexes.db` and `db/seed.db` files and updated their active documentation references.
- Added forward migration `db/migrations/1729000000010_db_integrity_and_index_cleanup.sql` with an Up section and a tested Down section.
- Added database checks for JSON shape, team roles and cross-table integrity; optimized indexes for the repository query shapes; removed redundant indexes and one redundant unique constraint.
- Verified fresh-install and migration-up shapes locally. Live Neon has not been migrated; that requires owner approval and a backup/snapshot.

## Script layout

Fresh installs run:

1. `db/schema/001_extensions.sql` through `019_rights.sql`
2. `db/schema/090_functions.sql` through `093_integrity_triggers.sql`
3. Every file in `db/indexes/`
4. `db/seeds/reference_data.sql`, `badges.sql`, `games.sql`, `feature_flags.sql`

Historical upgrades remain append-only under `db/migrations/`. `db/reset.db` is local-only, gitignored and drops the `public` schema; it must never be pointed at Neon or production.

## Schema and integrity changes

### Added constraints

- `team_members_role_check`: role is `leader` or `member`.
- JSON shape checks: `audit_logs.metadata`, `job_outbox.payload`, `quest_amendments.changes`, `vote_eligibility_snapshots.snapshot`, `quest_results.reward_allocation`, `result_adjustments.changes`, `badge_awards.evidence` and `portfolio_items.evidence` must be objects; `quest_results.ranking` and `leaderboard_snapshots.ranking` must be arrays.

### Added cross-table integrity triggers

- `quest_submissions_team_quest_check`: a submission team must belong to the submission's quest.
- `votes_submission_quest_check`: a vote's submission must belong to the vote's quest.
- `game_sessions_event_game_check` and `game_scores_event_game_check`: the game event and game must match.
- `game_scores_best_session_check`: a best session must belong to the same event, user and game as the score.

These close data-integrity gaps that foreign keys alone could not express because the referenced parent IDs are not carried together on the child rows.

## Index audit

Baseline before this refactor: 76 tables, 222 indexes, 28 non-internal triggers, 2 functions. Final fresh-install shape: 76 tables, 220 indexes, 33 triggers, 6 functions.

### Removed as redundant

- `moderation_cases_report_idx` — `report_id` already has an inline `UNIQUE` index.
- `notification_preferences_user_idx` — `user_id` is the primary key.
- `user_privacy_settings_user_id_idx` — prefix of primary key `(user_id, field)`.
- `zone_rules_zone_idx` — duplicates the unique constraint on `(zone_id, position)`.
- `game_sessions_event_user_idx` — duplicates `game_sessions_unique_attempt (game_event_id, user_id, attempt_number)`.
- `idx_votes_quest` — prefix of primary key `(quest_instance_id, voter_id)`.
- `idx_quest_amendments_quest` — duplicates the unique constraint on `(quest_instance_id, version)`.
- `votes_quest_instance_id_submission_id_voter_id_key` — primary key `(quest_instance_id, voter_id)` already enforces one vote per voter per quest.

### Rewritten for query shapes

- `notifications_user_created_idx`: `(user_id, created_at DESC, id DESC)`.
- `notifications_user_unread_idx`: same key plus `WHERE read_at IS NULL`.
- `audit_logs_actor_idx`: `(actor_user_id, created_at DESC, id DESC)`.
- `audit_logs_created_at_idx`: `(created_at DESC, id DESC)`.
- `job_outbox_status_available_idx`: `(status, available_at, id)`.
- `zone_posts_zone_created_idx`: `(zone_id, pinned DESC, created_at DESC, id DESC) WHERE status = 'published'`.
- `comments_post_created_idx`: `(post_id, created_at ASC, id ASC) WHERE status = 'published'`.

The trailing `id` keys support stable cursor pagination; the partial predicates exclude hidden/removed content from feed indexes.

### Added for queried paths

- `votes_submission_idx (submission_id)` for per-submission vote counts.
- `result_adjustments_result_idx (quest_result_id, created_at ASC)` for adjustment history.
- `xp_transactions_source_idx (source_id, user_id, created_at DESC)` for source/idempotency lookups.
- `badge_awards_user_source_idx (user_id, source_id, awarded_at DESC)` for growth/source reads.
- `portfolio_items_user_quest_idx (user_id, quest_instance_id, submission_id)` for submission/portfolio lookups.
- `appeals_case_idx (case_id) WHERE case_id IS NOT NULL` for appeal-by-case lookups.

## Validation performed (local throwaway PostgreSQL 18 cluster)

- `db/reset.db` completed from an empty schema: 76 tables, 220 indexes, 33 triggers, 6 functions; seed counts `20` skills, `1` badge, `4` games, `2` feature flags.
- Re-running all `db/seeds/*.sql` files completed with unchanged seed counts.
- Full migration chain through `node-pg-migrate` on a fresh database completed, including migration 0010.
- Migration 0010 Up on a database built from migrations 0000–0009 produced the same counts as the fresh splits. A schema-only dump comparison found no structural difference; only pg_dump's random `\restrict` token and the fresh schema's public-schema comment differed.
- Migration 0010 Down restored 222 indexes, 28 triggers and 2 functions; re-running Up restored 220 indexes, 33 triggers and 6 functions. The CLI down/up cycle also completed successfully (CLI counts include the `pgmigrations` table's own index).
- Integrity checks in a rolled-back transaction rejected: an invalid team role, a non-object outbox payload, a cross-quest team submission, a cross-quest vote, cross-game sessions and scores, and a mismatched best session. Valid vote and score writes succeeded.
- Unit suite: 13 files, 159 tests passed.
- Integration tests: all 13 assertions passed; all three suites then failed in `afterAll` cleanup because the existing append-only `audit_logs` trigger forbids the test's `DELETE FROM audit_logs`. This is a pre-existing test-cleanup issue, not a migration regression. The integration suite was not changed.

Not verified: live Neon migration, application E2E, production smoke, or owner visual checks. The old Phase 2/3 integration cleanup issue remains open.

## Deployment and rollback

1. **Back up first.** Take a Neon snapshot or branch before touching the live database.
2. **Reconcile history.** Confirm which migrations are recorded/applied on the target. The live database was last observed with 29 tables and may not have the full migration history tracked by `node-pg-migrate`; do not blindly run every migration if objects were applied manually.
3. **Apply migration 0010** to the direct/unpooled connection with owner approval:
   - `npm run migrate:up`, or
   - after verifying history, run only the Up section of `db/migrations/1729000000010_db_integrity_and_index_cleanup.sql`.
4. **Verify** table/index/trigger/function counts, run smoke checks, and confirm existing data satisfies the new checks (especially JSON columns and team roles). If an existing row violates a new check, fix it with an approved data migration before applying the constraint.
5. **Rollback:** prefer a forward-fix migration. For an emergency rollback of this migration only, the Up section's paired `-- Down Migration` section is tested locally and restores the previous indexes/unique constraint while removing the new triggers, functions and checks. If `node-pg-migrate` recorded the migration, `npm run migrate:down` can invoke it; otherwise execute the Down section manually with owner approval. Restore a snapshot if production data integrity is in doubt. Never use `db/reset.db` on Neon or production.

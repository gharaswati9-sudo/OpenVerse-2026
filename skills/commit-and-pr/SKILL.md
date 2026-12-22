---
name: commit-and-pr
description: Use when committing, branching or opening a pull request.
---

**Branches:** `main` is always deployable. Work on `feat/`, `fix/`, `chore/`, `docs/` branches.

**Format** (Conventional Commits, enforced by commitlint):
```
type(scope): imperative summary, max 72 chars

Why the change was needed.
Refs: FR-ZONE-04
Phase: 2.1
```
Types: feat, fix, refactor, test, docs, chore, perf, ci. Scopes: module names (zones, quests, auth…), `db`, `ui`.

**Before committing:** `npm run lint && npm run typecheck && npm run test`; read `git diff --staged` for secrets, debug logs and unrelated files.

**Rules:** one logical change per commit; migration and the code needing it may share a commit; never `--no-verify`, never force-push `main`; commit only when the step or owner calls for it; push only when asked.

**PR:** what, why, how verified, screenshots for UI (mobile + desktop), migration and rollback notes.

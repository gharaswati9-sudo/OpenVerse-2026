---
name: follow-phases
description: Use when starting, continuing or finishing a step in PHASES.md.
---

1. Open `PROGRESS.md`; take the first unticked step in `PHASES.md`. Never skip a gate.
2. Look up each FR ID for that step in `docs/SRS.md`.
3. Write a short plan: files, migrations, tests, open questions. Ask if a question changes the design.
4. Branch `feat/p<phase>-<step>-<slug>`.
5. Build in small slices: migration → repository → service + policy → route/action → UI → tests.
6. Run `verify`.
7. Tick boxes, add a row to `PROGRESS.md`, commit.
8. Report: done, verified, not verified, next step. Then stop.

Gate steps (x.5): do not build new features; test, list defects, fix, and wait for the owner's review.

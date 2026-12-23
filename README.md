# Zonbify — planning & preparation kit

![Zonbify](public/brand/logo/zonbify-logo-600w.png)

This repo holds the plan, rules and config for building Zonbify. **It contains no application code.**

## How it works, step by step

1. **Unzip** and open the folder in your editor or coding agent (Claude Code, Cursor, Codex, etc.).
2. **Set up Git:** `git init && git add -A && git commit -m "chore: add planning kit"`.
3. **Read** `docs/DECISIONS.md` and confirm or change the proposed answers.
4. **Env:** `cp .env.example .env` and fill only what Phase 1 needs (database, Google sign-in). Never use `.env.local`.
5. **Start the agent** with: _"Read AGENTS.md, then do the next unchecked step in PHASES.md."_
6. The agent **plans one step**, builds it, verifies it and commits it.
7. It **ticks the box** in `PHASES.md` and writes a short note in `PROGRESS.md`.
8. **You review**, then say "next step".
9. At each phase's **step 5** you test the phase yourself and request changes.
10. **Phase 5** verifies the whole product before anyone outside can use it.

`npm install` works now. `npm run dev` and the other scripts work only after Phase 1, Step 1 creates the app and tool configs.

## Map

| File                   | What it is                                                                   |
| ---------------------- | ---------------------------------------------------------------------------- |
| `AGENTS.md`            | Rules every agent follows (start here)                                       |
| `PHASES.md`            | The build plan                                                               |
| `PROGRESS.md`          | Where the build currently stands                                             |
| `SKILLS.md`, `skills/` | How to do recurring tasks                                                    |
| `DESIGN.md`            | Brand, colours, type, UX rules                                               |
| `docs/`                | Architecture, behaviour, data/API, security, operations, decisions, full SRS |
| `docs/OPERATIONS.md`   | Launch/operations runbook: secrets, backups, monitoring, rollback, incidents |
| `public/brand/`        | Logo variants, icons, social images                                          |

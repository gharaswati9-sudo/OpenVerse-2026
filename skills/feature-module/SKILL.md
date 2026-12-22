---
name: feature-module
description: Use when adding a feature, server action or API route.
---

Layout: `src/modules/<name>/{schema,policy,repository,service}.ts`; route handlers in `src/app/api/v1/`.

Order inside every write:
1. Authenticate session.
2. Rate limit.
3. Validate with Zod.
4. Authorize via the module policy (role is per Zone).
5. Run the service (transaction if it touches capacity, votes, results or XP).
6. Audit privileged actions; queue side effects in `job_outbox`.
7. Return the standard envelope (`docs/DATA_AND_API.md`).

Modules call each other through services, never each other's tables. Mark server files `import "server-only"`. Test: allowed, forbidden, invalid and duplicate/retry.

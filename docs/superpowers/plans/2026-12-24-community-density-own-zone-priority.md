# Community Density, Own-Zone Priority, Zone Quest Link, Radar Data — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the community UI denser, prioritize Activities/Quests/Games that belong to Zones the viewer belongs to, expose the full Zone member list, add a Zone→Quests creation link with zone preselection, add seed coarse locations for the Radar, and stop logging DB idle-client closures as errors.

**Architecture:** The list services will sort their returned items by an `isOwnZone` flag, where that flag is true when the item's `zoneId` belongs to a Zone the viewer is a member of. The Zone detail will fetch all members using the known member count. The Zone page will link to `/quests?zoneId=<zone.id>`, and the Quests page will preselect that Zone in the create form. CSS will reduce main/detail padding. Seed data will gain coarse `zone_locations` rows. The pg pool idle-client handler will log at info level.

**Tech Stack:** Next.js App Router, React, TypeScript, vanilla CSS, PostgreSQL.

**Spec:** User request from 2026-12-24: “priorotize my own community/zone things first” → own-Zone means Zones the viewer belongs to.

## Global Constraints

- No new dependencies.
- No DB schema changes.
- Keep authorization rules unchanged.
- Keep SQL parameterized.
- Do not edit `.env*` files.
- Do not modify secrets.
- Keep CSS in split vanilla files under `styles/css/`.
- Existing public APIs and import paths remain stable.

## Review Focus

- Zone with more members than the current 50-item cap must show all members to Zone members.
- A viewer who belongs to multiple Zones must see items from those Zones first, while preserving the existing order within each group.
- A Zone manager with permission to create quests must see and be able to use the Zone→Quests link.
- The Radar must show map pins from the seeded coarse Zone locations once the MapTiler key is configured.
- DB idle-client closures must not be logged as `level: "error"`.

---

### Task 1: Show all Zone members

**Files:**
- Modify: `src/modules/zones/service.ts`
- Test: existing zone service tests

**Interfaces:**
- Consumes: `repository.listZoneMembers(zoneId, cursor, limit)`
- Produces: full `members: ZonePersonView[]` for Zone members.

- [ ] **Step 1: Change the Zone detail member fetch to use the zone’s member count as the limit**
- [ ] **Step 2: Run typecheck and unit tests**
- [ ] **Step 3: Verify a Zone with more than 50 members returns all of them**

---

### Task 2: Own-Zone-first ordering for Activities, Quests, and Games

**Files:**
- Create: `src/lib/zone-priority.ts`
- Modify: `src/modules/activities/service.ts`
- Modify: `src/modules/quests/service/quests.ts`
- Modify: `src/modules/games/service/events.ts`
- Test: `tests/unit/zone-priority.test.ts`

**Interfaces:**
- Produces: `sortByOwnZoneFirst<T extends { zoneId: string | null }>(items: T[], ownZoneIds: Set<string>): T[]`

- [ ] **Step 1: Write a failing unit test for `sortByOwnZoneFirst`**
- [ ] **Step 2: Implement the sort: own-zone items first, then preserve the original order within each group**
- [ ] **Step 3: Fetch the viewer’s Zone IDs in each service and sort the returned item list**
- [ ] **Step 4: Run the unit test, typecheck, and unit tests**

---

### Task 3: Zone page → Quests with preselected Zone

**Files:**
- Modify: `src/app/(app)/(shell)/zones/[slug]/page.tsx`
- Modify: `src/app/(app)/(shell)/quests/page.tsx`
- Modify: `src/components/quests/QuestLoopClient.tsx`
- Test: existing Quest and Zone page tests

**Interfaces:**
- Produces: `QuestLoopClient` accepts `initialZoneId?: string | null`
- Produces: a “Create quest” link on the Zone page, linking to `/quests?zoneId=<zone.id>`

- [ ] **Step 1: Add the link when `zone.viewerCanCreateQuest` is true**
- [ ] **Step 2: Parse `zoneId` from the Quests page search params and pass it as `initialZoneId`**
- [ ] **Step 3: Preselect that Zone in the create-quest form**
- [ ] **Step 4: Run typecheck and unit tests**

---

### Task 4: Reduce main/detail padding

**Files:**
- Modify: `styles/css/layout.css`
- Modify: `styles/css/pages/community.css`
- Test: visual/build check

**Interfaces:**
- Consumes: `.app-main` and `.community-layout`

- [ ] **Step 1: Reduce `.app-main` vertical padding and `.community-layout` gap**
- [ ] **Step 2: Run build and inspect the main community pages**

---

### Task 5: Add seed coarse locations for the Radar

**Files:**
- Modify: `db/seeds/seed_data.sql`

**Interfaces:**
- Produces: `zone_locations` rows for the public, non-online seeded Zones.

- [ ] **Step 1: Add one coarse `zone_locations` row per intended public local Zone**
- [ ] **Step 2: Run the seed against a local DB and confirm `/radar` map points exist**
- [ ] **Step 3: Confirm the MapTiler key is configured separately; the app code only needs to consume the existing map data**

---

### Task 6: Log DB idle-client closures as info

**Files:**
- Modify: `src/lib/db/index.ts`

**Interfaces:**
- Consumes: `logEvent(level, event, fields)`

- [ ] **Step 1: Change the pool `error` handler from `logEvent("error", ...)` to `logEvent("info", ...)` and rename the event to `db.pool_idle_client_error`**
- [ ] **Step 2: Run typecheck and unit tests**

---

## Self-Review

- Spec coverage: all six requested behaviors have a task.
- Step scan: each task has one concrete deliverable.
- Type consistency: item sort relies on `zoneId` on Activities, Quests, and Games.
- Review Focus: each line has a task or test.

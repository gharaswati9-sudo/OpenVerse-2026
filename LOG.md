# Rolling product plan

Work on v1. Prioritize finding a Zone, creating one and playing games. Historical phase documents are archived.

- [x] Restructure the individual quest page so the safety notice, Zone breadcrumb, task brief, dates, participation, comments, teams and submissions have clear responsive styling. Move rules and safety details into a collapsed disclosure.
- [x] Update the video pitch script for judges: add the quest flow (Zone managers create quests, members submit evidence, manager review and community vote, 100 XP and Quest finisher on finalization), current game modes and claim guardrails.
- [x] Expand the pitch guide with the actual Discover, Zone, quest, activity and profile flows. State that approved finalized quests grant 100 XP and the Quest finisher badge, and that there is no spendable currency.
- [ ] Finish lint, typecheck, unit and production build checks, then make one final commit. Visual browser review is unavailable in this session because the browser host did not connect.

- [x] Applied the existing 1729000000011 quest comments migration to Neon after confirming the table was absent. The application query succeeded for all 12 quests. A temporary write and read succeeded and were rolled back.
- [ ] Review the new profile layout and quest detail pages in a signed-in browser at desktop and mobile widths.

- [x] Moved XP and recent badges up on Profile, added daily bests and linked to the Quests tab. Reviewed finalization and scoring code. No spendable currency. Check populated and empty profiles in Chromium next.

- [x] Rewrote the demo seed and rehearsed both fresh loading and updates locally. Applied 262 matching demo record changes on Neon. Verified 32 users and 48 distinct problem replies. Dates and existing participation were retained.

- [x] Review navigation, discovery, hosting, listing privacy and marketing claims.
- [x] Restore Activities and Quests in the signed-in sidebar and mobile header. Confirmed both routes in source. Mobile rendering remains unchecked.
- [x] Align Support with Zone membership, scope draft problems to the selected Zone and refresh attendance from the server. Reviewed the UI and service paths.
- [x] Moved the optional problem photo upload above the comment box. Photos publish separately. Browser upload check pending.
- [ ] Check member and visitor support, linked drafts, activity creation, RSVP, attendance and cancellation in Chromium after these edits.
- [x] Checked a seeded activity in isolated Chromium and PostgreSQL. Decline persisted, yes added a guest, attendance toggled, cancellation removed the guest and reopened the spot. Typecheck passed. Full activity creation and event cancellation still need a separate walkthrough.
- [x] Promote Games, Discover and Zones, connect Zones with events, simplify the pitch and remove obsolete phase promotions.
- [x] Restrict unlisted game directory entries to members and platform admins with owner approval. Preserve direct links.
- [x] Add solo play, replay and leaderboard feedback, then exercise games against isolated Postgres.
- [x] Refresh public navigation, themes, grid, icons and skeletons. Verify both session states and themes.
- [x] Improve route skeletons, loading animation and navigation performance. Verify production transitions.
- [x] Check the full organizer journey from the UI. Create a Zone, invite a member, schedule a custom event and review results. Complete ranked runs for the other three games.
- [ ] Run two pilot events per participating club. Measure repeat hosting, returning players, support time and willingness to pay before investing in paid tools.

## 2026-12-29

Changed the app shell, Home, Zones, Games, public page, pitch, README and instrumentation. Removed the spinner dependency, added a Webpack fallback and retained the existing default dev server. The cause of node_modules writes remains unknown. Keep secondary workflows available from Home. Old Learn links redirect to Quests.

Lint passed with two demo script warnings, typecheck and 160 unit tests passed before the final edits. Removed both unused declarations afterward. Six in-memory SQL predicate cases passed. Final production build passed with network access for fonts. Chromium checked the public page at 320, 375, 768, 1024 and 1280px without horizontal overflow or page errors. Fixed mobile header overlap. No authenticated walkthrough, real Postgres verification, production deployment or commercial validation.

## 2026-12-29 / Solo play

The Games catalog offers unlimited practice and daily ranked play. Each game gets one UTC leaderboard on demand with 20 attempts per account. The system schedules it with a stable ID, using existing events, sessions and verified scores. Manual platform event creation stays admin-only. No migration needed. Rankings refresh on submission and every 30 seconds while the play-page refresh control is visible. Simplified the connection pool and parallelized independent game detail reads.

Verified lint, typecheck, 160 unit tests and production build. Local PostgreSQL 18 plus Chromium with synthetic accounts verified four interactive practice boards, saved board recovery for 2048, sliding puzzle and memory match, ranked tic-tac-toe 0/100/0 retaining best 100, rank 3 to 1, 20 successful starts followed by HTTP 409, and unlisted Zone listing exclusion, direct link and membership access. Mobile route smoke covered Home, Games, Zones, creation, Radar, profile, settings, inbox, activities and quests. Desktop Games and Zones loaded. Temporary database stopped. No deployment, live Neon or pilot.

## 2026-12-29 / Interface refresh

Updated the public session links, nine FAQs, compact cream and slate themes, Material icons, supplied ShapeGrid, and skeletons. Lint, types, 160 unit tests and build passed. Chromium verified signed-in and guest links, an FAQ, theme switching, sidebar resizing, Zone navigation and ranked entry against isolated Postgres. No full route-by-route or production review. Next, run the organizer walkthrough above.

## 2026-12-29 / Loading and navigation polish

Added destination-specific animated skeletons across route boundaries and shared inline loading states. Added reduced-motion handling and compact responsive variants. Added lightweight link transition feedback, deferred the Radar map until it approaches the viewport, and streamed the Home feed after the profile shell. Kept Next's existing route prefetch behavior. Moved optional browser Sentry initialization behind a dynamic import so the SDK does not load on every visit without a configured DSN. Removed ShapeGrid's per-frame resize work and now resize on observed or window changes.

Verified the production loading transitions in Chromium for Games, Zones and Profile under network throttling; skeleton variants rendered and shimmer animation advanced. Captured existing Next route prefetch requests. `node scripts/testlint.js` passed lint, typecheck, 160 unit tests and production build after the code changes. Organizer walkthrough and real pilot checks remain open; no live deployment or commercial validation.

## Local organizer and admin checks

Chromium with isolated PostgreSQL verified private Zone creation, invite acceptance, scheduling, play and the identical verified score in organizer standings. Separate runs passed for the three remaining daily games and the admin overview at desktop and 390px. Successful form writes now navigate with a full page load. Admin navigation includes the catalog for platform admins. No schema changes.

## Club pilot worksheet

Use one row per consenting club. Run a first challenge and invite the same organizer to host a second within 14 days. Count distinct players with verified scores. Record aggregate overlap only. Divide returning players by first-event players, leaving the rate blank if nobody played. Ask the budget holder which task they would pay to simplify and what price they could commit to.

| Club alias | First date / players | Second date / players | Same host within 14 days | Returning players / rate | Support minutes | Price commitment |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

# Decisions

## Fixed by the SRS (§19.1)
Responsive web first; local + global Zones; privacy-first location; persistent Zones, time-bound quests/activities; no cash payouts; focus rooms before media; managed WebRTC only; free core.

## Gaps found in the SRS — proposed answers (owner to confirm)
| # | Issue | Proposed |
|---|---|---|
| 1 | Profile visibility includes "connections" (FR-PROF-02), but no connections feature or table exists | Drop that option in the pilot |
| 2 | Votes and results are unique per *quest*, but recurring quests create instances (FR-QUEST-10) | Key both on quest instance |
| 3 | Waitlist is in FR-ACT-02 but listed under Release 2 | Defer; show "full" in pilot |
| 4 | Recurring and chain schedules (FR-QUEST-04) are required, but recurrence is Release 2 | One-time quests only; keep the instance table |
| 5 | Tie-break policy is required but not defined | Judge score if any, else earliest final submission |
| 6 | One vote or several per quest? | One, changeable until deadline |

## Technical
| Topic | Choice | Note |
|---|---|---|
| Auth.js | `next-auth` 5 beta, pinned | npm "latest" is still v4 (checked 22 Dec 2026); review before launch |
| TypeScript / ESLint | 6.0.x / 9.x | newer majors exist; upgrade once the Next tooling supports them |
| Migrations | node-pg-migrate, SQL files | no ORM |

## Still open
Pilot city/campus · tile and geocoding provider · PostGIS on chosen Neon plan · hosting plan terms · moderation owner.

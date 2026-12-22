# Domain behaviour

## Permissions (per Zone unless "platform")
| Action | Member | Moderator | Leader | Owner |
|---|---|---|---|---|
| Join, submit, vote if eligible, report | ✓ | ✓ | ✓ | ✓ |
| Hide content, review reports, limited sanctions | | ✓ | ✓ | ✓ |
| Publish quests/activities, approve proposals | | | ✓ | ✓ |
| Appoint roles, transfer, archive | | | | ✓ |

Visitors see public previews only. Mentors act only within their assigned program. Platform safety actions override Zone owners; all are audited.

## State machines (only these transitions; anything else is 409)
- **Quest:** draft → published → open → in_progress → submissions_closed → review → voting → finalized → archived. Cancel (with reason) from any state before finalized. Judge-only quests skip voting.
- **Submission:** draft → submitted → approved | needs_changes | rejected. needs_changes → submitted (before review ends). draft/submitted/needs_changes → withdrawn. Moderators may hide any.
- **Problem:** open → under_review → accepted → converted; or duplicate / deferred / declined (reason required).
- **Join request:** pending → approved | declined | cancelled.

## Invariants
- No self-vote; one vote per voter per quest instance; team members cannot vote for their own team.
- Published rules and rewards change only by versioned amendment with notification.
- Finalized results and XP are never edited; corrections are reversal entries with a reason.
- No XP for likes, volume or purchases.
- Last owner cannot leave without transferring or archiving.

## Failure behaviour
Geolocation denied → manual city. Map/geocoder down → list view. Email down → outbox retries; in-app notification still exists. Upload fails → keep the draft.

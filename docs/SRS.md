

**ZONBIFY**

**CREATE YOUR ZONE. CHANGE YOUR WORLD.**

**SOFTWARE REQUIREMENTS SPECIFICATION
& PRODUCT BLUEPRINT**

Version 1.0 | 22 December 2026
Responsive Web Application | Solo-developer implementation baseline

*A connected ecosystem for local discovery, communities,
learning, collaboration and real-world quests.*

# Contents

* Document control
* 1. Executive summary
* 2. Product vision, goals and non-goals
* 3. Product principles and differentiation
* 4. Users, personas and roles
* 5. Information architecture and navigation
* 6. Functional requirements
* 7. Real-time architecture: WebSocket, WebRTC and fallback
* 8. System architecture and technology stack
* 9. Data model and database requirements
* 10. API and integration requirements11. External APIs, services and free-tier strategy
* 12. Security, privacy and legal requirements
* 13. Reliability, performance and accessibility
* 14. Monetization and business model
* 15. Analytics and product success metrics
* 16. Release plan and solo-developer scope
* 17. Testing and acceptance criteria
* 18. Deployment, operations and production readiness
* 19. Risks, assumptions and open decisions
* 20. Glossary
* 21. References and provider documentation

# Document control

|  |  |
| --- | --- |
| **Field** | **Value** |
| **Product** | Zonbify — Create Your Zone. Change Your World. |
| **Document** | Software Requirements Specification (SRS) and Product Blueprint |
| **Version** | 1.0 — Final baseline for implementation |
| **Date** | 22 December 2026 |
| **Platform** | Responsive web application / optional installable PWA later |
| **Primary audience** | Solo developer, hackathon reviewers, early pilot communities |
| **Status** | Proposed product baseline; legal, provider quotas and production settings must be re-verified before launch |

This document consolidates the original Zonbify concept and the subsequent product decisions into one implementation-oriented specification. It is intentionally scoped for a solo developer: a modular monolith, managed infrastructure, progressive releases, and no custom media-server operation at launch.

# 1. Executive summary

Zonbify is a location-aware, community-powered platform where people discover Zones, meet collaborators, learn skills, play community quest games, participate in quests and activities, and turn ideas or local problems into demonstrable outcomes.

Tagline: Create Your Zone. Change Your World.

Product promise: Find people and places where your interests matter; learn something useful; do something together; show what you achieved.

Zonbify is not intended to be another general-purpose social feed, a clone of Discord, or a conventional course marketplace. Its distinctive workflow connects local discovery → community → learning → team formation → quests/projects → evidence → recognition/portfolio → real-world outcomes.

* Local and global Zones coexist. Local discovery uses approximate location and user-controlled visibility; global Zones are interest-based.
* Zones are persistent communities. Activities, events, quest games and quests are time-bound or session-based objects inside or associated with a Zone.
* Members can propose problems and ideas. Authorized leaders can turn suitable proposals into structured quests or projects.
* Users can learn through curated Skill Paths, peer help, mentoring and practical challenges—not just consume content.
* Admin-curated single-player quest games and community game events provide low-cost, structured engagement. Focus rooms are dropped from the pilot; live audio/video and screen sharing are not in the pilot and would only be added later through a managed WebRTC provider (owner decision 2026-12-23).
* XP, badges and portfolios reward demonstrated contribution, collaboration and learning—not raw posting or popularity.
* Safety, privacy, moderation, accessibility and operational controls are first-class requirements.

Target launch wedge: college/campus communities, creators and makers, and local interest groups in one pilot city. Do not launch as a generic platform for everyone. Seed real Zones, leaders, activities and quests before broad public discovery.

# 2. Product vision, goals and non-goals

## 2.1 Vision

Make it easy for people to create a meaningful community around a place, interest, skill or problem—and turn that community into a place where people learn, collaborate and do things.

## 2.2 Product goals

1. Help a new user find at least one relevant Zone, activity, quest or learning opportunity quickly.
2. Let a user create or join a Zone with clear ownership, roles and safety controls.
3. Make local discovery useful without exposing a person's precise location.
4. Enable Zone leaders to host activities, quests and collaborative projects with transparent rules.
5. Help members learn skills and demonstrate them through reviewed work and portfolio evidence.
6. Provide repeatable reasons to return: study sessions, upcoming activities, quest milestones, feedback and team progress.
7. Provide an understandable, accessible, fast interface on mobile and desktop browsers.
8. Keep the system affordable and maintainable by one developer using managed services and open standards.

## 2.3 Non-goals for the first production release

* Native iOS, Android or desktop applications. The first product is a responsive web app; a PWA may be added later.
* Always-on GPS tracking, friend tracking, background location collection or public live user maps.
* An open-ended public dating or matchmaking product.
* A full LMS with course authoring, examinations, certificates or a video-course marketplace.
* A custom WebRTC SFU, TURN fleet, chat infrastructure cluster or Kubernetes deployment.
* Automated cash payouts, escrow, gambling, paid voting or pay-to-win progression.
* AI making moderation, safety, winner-selection or high-impact decisions without human review.
* Guaranteed identity verification, guaranteed physical safety, or claims that a community-voted submission is objectively true.

# 3. Product principles and differentiation

## 3.1 Core product principles

1. Action over passive scrolling: prioritize activities, learning, progress and useful contributions.
2. Community ownership with guardrails: users can create Zones, but roles, moderation and platform rules protect members.
3. Privacy by default: precise location is never public by default; presence is opt-in and revocable.
4. Proof over popularity: achievements and skill badges require evidence or meaningful peer/mentor review.
5. Beginner-friendly collaboration: skill levels and learning goals should make it safe to join without already being an expert.
6. One coherent product: every module should connect to Zones, activities, learning or quests rather than become a disconnected mini-app.
7. Progressive complexity: launch a complete small experience before advanced matching, live media or monetization.

## 3.2 Competitive landscape and positioning

|  |  |  |  |
| --- | --- | --- | --- |
| **Adjacent product/category** | **What users already get** | **Zonbify must not pretend to replace** | **Opportunity / differentiation** |
| **Meetup / local event platforms** | Local groups, event discovery and attendance | Mature event discovery and large event inventory | Connect events to persistent Zones, skill growth, teams, quests and evidence of what participants made or changed. |
| **Discord / community chat** | Channels, voice, video, community moderation | Mature always-on chat and voice communities | Structure collaboration around outcomes: a Zone has problem board, learning paths, quests, quest games, submissions and portfolio records. |
| **Strava / activity challenges** | Activity tracking, clubs, challenge goals and leaderboards | Specialist fitness tracking and wearable integrations | Support broad creative, learning, maker, civic and problem-solving quests, not only athletic metrics. |
| **Reddit / social feeds** | Discussion, interest discovery and user-generated posts | Massive content graph and feed scale | Make the feed secondary to actionable opportunities, project updates, event participation and proof. |
| **Skool / learning communities** | Courses, community and gamified engagement | Mature course delivery and creator monetization | Link learning to practical skill paths, community quest game events and real project/quest evidence. |
| **Casual game platforms** | Small browser games, daily puzzles and leaderboards | Specialized game catalogs and live multiplayer | Connect admin-curated single-player quest games to Zones, community events, non-cash recognition and applied quests. |

Differentiation statement: Zonbify's defensible product hypothesis is not that any single feature is new. It is that local discovery, communities, skill-building, synchronous collaboration and evidence-backed real-world quests are connected in one journey. This is a hypothesis to validate with users, not a claim of being the first or only platform to do it.

## 3.3 Signature experiences

* Zone Radar: discover Zones, activities, quests and optionally discoverable people by approximate area, interests and skills.
* Problem-to-Quest: a member proposes a problem; the Zone discusses it; a leader converts it into safe, measurable quests.
* Skill-to-Quest: a member learns a skill, practices it, joins a team and demonstrates it in a real project.
* Quest Games: admin-curated small single-player games that community admins attach to time-bound events for their Zones.
* Proof of Growth: completed projects and reviewed contributions become a portfolio of demonstrated capabilities.
* Impact Chains: related quests form a staged path from understanding a problem to testing and documenting a solution.

# 4. Users, personas and roles

|  |  |  |
| --- | --- | --- |
| **Persona** | **Needs** | **Typical journey** |
| **New member / student** | Find welcoming people, study partners, beginner-friendly activities and practical experience | Onboard → choose interests/skills → discover local/campus Zones → join a quest game event or starter quest → share evidence. |
| **Creator / maker** | Find collaborators, feedback, tools and challenges | Create/join maker Zone → post an idea → form a team → build → submit project → add to portfolio. |
| **Zone owner / leader** | Build an active community and safely organize programs | Create Zone → configure rules → appoint moderators → publish events/quests → review outcomes. |
| **Mentor / facilitator** | Help learners and run sessions without managing a whole platform | Create a Skill Path or workshop → host a game event or session → review work → provide feedback. |
| **Moderator** | Keep people and content safe | Review reports/queues → take proportionate action → document decisions → handle appeals. |
| **Platform administrator** | Protect the service and resolve platform-level abuse | Review escalated reports → manage accounts/feature flags → audit privileged actions. |

## 4.1 Platform roles

|  |  |  |
| --- | --- | --- |
| **Role** | **Scope** | **Permissions** |
| **Visitor** | Public pages | Browse public Zone previews, public activities and public profiles with limited fields; cannot interact. |
| **Member** | Own account | Create profile; join/leave Zones; join activities/quests; play quest games; submit; vote when eligible; block/report; manage privacy. |
| **Zone owner** | One Zone | Full Zone settings, appoint leaders/moderators, transfer ownership, archive/delete subject to retention and active obligations. |
| **Zone leader** | Assigned Zone | Manage members, publish quests/events/Skill Paths, approve proposals, schedule community quest game events, review Zone-level submissions. |
| **Zone moderator** | Assigned Zone | Moderate content/members, review reports, hide content, apply limited sanctions; cannot change billing/ownership. |
| **Mentor / facilitator** | Assigned program or Zone | Host approved sessions, provide feedback and review evidence within assigned scope. |
| **Platform moderator** | Platform | Handle escalated reports, suspend accounts/content, apply platform policy. |
| **Platform administrator** | Platform | Manage system configuration, the quest game catalog and privileged access; all actions audited. |

Roles are additive only where necessary and must be checked server-side for every mutation. A user can hold different roles in different Zones. A Zone owner cannot override platform-level safety enforcement.

# 5. Information architecture and navigation

## 5.1 Primary navigation

|  |  |  |
| --- | --- | --- |
| **Destination** | **Purpose** | **Key content** |
| **Home** | Personalized starting point | Joined Zones, next activity, active quests, game event invitations, learning progress, relevant updates. |
| **Radar / Explore** | Discover nearby and global opportunities | Map/list toggle; Zones, activities, quests and opt-in people discovery; filters. |
| **Zones** | Manage communities | Joined, owned and saved Zones; Zone creation. |
| **Learn** | Build skills | Skill Paths, resources, practice quests and mentors. |
| **Inbox** | Communication | Notifications, direct messages if enabled, Zone conversations and invitations. |
| **Profile** | Identity and progress | Bio, interests, skills, portfolio, badges, privacy, account settings. |

## 5.2 Zone navigation

* Overview
* People and roles
* Problem board
* Quests and projects
* Activities and events
* Quest games and game events
* Learning / Skill Paths
* Feed and announcements
* Leaderboard and achievements
* Settings and moderation (role-gated)

## 5.3 UX requirements

* Mobile-first responsive layouts with desktop side navigation and mobile bottom navigation.
* Use progressive disclosure: show the next useful action, not every feature at once.
* Every empty state explains what the user can do next (e.g., create first activity, invite members, propose a problem).
* Use clear labels such as Zone, Quest, Activity, Quest Game and Skill Path consistently.
* Use accessible contrast, keyboard navigation, visible focus states, semantic HTML, reduced-motion support and screen-reader labels.
* Target WCAG 2.2 AA as the accessibility baseline; test common flows with keyboard and mobile screen readers.
* Support loading, empty, offline, permission-denied, error, retry and success states.
* Use skeletons sparingly; avoid excessive animation, autoplay audio/video and dark-pattern prompts.

# 6. Functional requirements

## 6.1 Account, authentication and onboarding

* FR-AUTH-01: Users can sign in using Google OAuth through Auth.js; account linking must use verified provider identity and safe callback handling.
* FR-AUTH-02: The app creates a unique internal user ID and a unique username; username changes are rate-limited.
* FR-AUTH-03: Onboarding collects only required profile data: display name, username, age eligibility confirmation, interests, optional skills, and optional city/area.
* FR-AUTH-04: Users can skip optional fields and edit them later.
* FR-AUTH-05: Users can export account data and request account deletion; deletion workflow handles content ownership, legal retention and anonymization.
* FR-AUTH-06: Sessions use secure, HttpOnly, SameSite cookies; sign-out revokes/invalidates session as designed.
* FR-AUTH-07: No Google Drive, Calendar, Contacts or Gmail scopes are requested unless a future feature explicitly requires them.

## 6.2 Profiles, interests and skills

* FR-PROF-01: Profile supports avatar, display name, username, short bio, city/area label, interests, skills and links.
* FR-PROF-02: Each profile field has a visibility setting where appropriate: public, Zone members, connections, or private.
* FR-PROF-03: Users can declare skill level as learning, beginner, intermediate or advanced; this is self-reported until evidence is reviewed.
* FR-PROF-04: Portfolio entries link to completed quests/projects and describe the user's contribution.
* FR-PROF-05: Profile never displays exact home coordinates or private contact information.

## 6.3 Zones

* FR-ZONE-01: Any eligible registered member can create a Zone, subject to anti-spam limits and platform policy.
* FR-ZONE-02: Zone fields include name, slug, purpose, category, description, cover image, visibility, join policy, local/global scope, optional approximate geographic area, rules and owner.
* FR-ZONE-03: Zone visibility: public discoverable, unlisted by link, or private/invite-only.
* FR-ZONE-04: Join policy: open, request-to-join, or invite-only.
* FR-ZONE-05: Members can join, leave, mute or report a Zone.
* FR-ZONE-06: Owners can appoint leaders and moderators, define Zone guidelines and configure member permissions.
* FR-ZONE-07: Zone owner transfer, archive and deletion require confirmation; active events, prizes and participant records must be resolved first.
* FR-ZONE-08: Zone pages show a clear purpose, active opportunities, rules, leaders, member count and recent meaningful activity.

## 6.4 Zone Radar and location discovery

* FR-GEO-01: Location is optional. Users can browse by manually selected city/area without granting browser geolocation.
* FR-GEO-02: If permission is granted, the browser location is used for a one-time discovery query; no continuous tracking is performed.
* FR-GEO-03: Store only the minimum location precision needed for discovery. Prefer city/area or geohash/coarse coordinates; exact user coordinates are not public.
* FR-GEO-04: Radar supports map and list views, radius filters, categories, date filters, online/offline/hybrid and accessibility filters.
* FR-GEO-05: Map layers include Zones, activities/events and quests; people layer is disabled by default and requires explicit opt-in.
* FR-GEO-06: The API returns approximate distance bands or rounded distances, not exact coordinates for user profiles.
* FR-GEO-07: Activities can expose exact venue details only to approved/RSVP'd participants according to organizer settings.
* FR-GEO-08: A user can disable location-based discovery and clear saved location.
* FR-GEO-09: Location queries must be rate-limited, bounded and indexed; map viewport queries must not return the entire user base.
* FR-GEO-10: If geolocation is denied, the app remains fully usable with manual location selection or global discovery.

## 6.5 Activities and meetups

* FR-ACT-01: Authorized Zone roles can create an activity with title, description, format (online/offline/hybrid), start/end time, timezone, capacity, venue privacy, eligibility, host, safety notes and cancellation policy.
* FR-ACT-02: Members can RSVP, cancel RSVP, join a waitlist and receive updates.
* FR-ACT-03: Organizers can check attendance manually; no covert location verification is used.
* FR-ACT-04: Activity pages show host, rules, approximate area, participant count and report action.
* FR-ACT-05: Activities may be linked to a quest, Skill Path, Zone or project.
* FR-ACT-06: Public event pages must not reveal private venue details before the configured access condition.

## 6.6 Problems and ideas

* FR-PROB-01: Zone members can submit a problem/idea with title, context, category, desired outcome, optional location area, attachments and safety considerations.
* FR-PROB-02: Members can comment, support, refine or report a proposal.
* FR-PROB-03: Authorized leaders can mark proposals as under review, accepted, converted to quest, duplicate, deferred or declined with a reason.
* FR-PROB-04: A proposal can generate multiple linked quests in an Impact Chain.
* FR-PROB-05: The platform must prohibit instructions that encourage trespassing, unsafe repairs, harassment, vigilantism or unapproved changes to public infrastructure.

## 6.7 Quests and projects

* FR-QUEST-01: A quest belongs to one Zone or is explicitly designated cross-Zone with participating Zone approvals.
* FR-QUEST-02: Quest types: Invent, Explore, Impact, Experiment and Mystery; custom categories may be configured by platform admins.
* FR-QUEST-03: Quest formats: individual, team or either; mode: online, offline or hybrid.
* FR-QUEST-04: Schedule types: weekly recurring template, monthly recurring template, special one-time quest, and staged quest chain.
* FR-QUEST-05: A quest defines title, goal, brief, category, difficulty, rules, eligibility, capacity, required skills, deliverables, evidence criteria, start/end dates, submission deadline, review window, voting window, rewards, safety guidance and organizer.
* FR-QUEST-06: Submission deadline and voting deadline are separate fields and must be displayed in the user's timezone.
* FR-QUEST-07: Quest lifecycle: draft → scheduled/published → open → in progress → submissions closed → review → voting → finalized → archived/cancelled.
* FR-QUEST-08: Members can join/leave before configured cutoff; teams can be formed within quest rules.
* FR-QUEST-09: Quest rules and rewards are locked after publication except via a versioned amendment with participant notification.
* FR-QUEST-10: Recurring quests create separate quest instances with independent dates, entries, votes and results.
* FR-QUEST-11: Quest chains unlock the next stage only when prerequisites are met.
* FR-QUEST-12: Organizers can pause/cancel a quest with a reason and notification; reward and participant handling is explicit.

## 6.8 Teams and collaboration

* FR-TEAM-01: Members can create teams for eligible quests or projects, subject to capacity and membership rules.
* FR-TEAM-02: Team records include name, purpose, leader, members, roles, skills sought and current status.
* FR-TEAM-03: Members can request to join or accept invitations; team leader can approve/decline.
* FR-TEAM-04: Team roles/tasks are optional but supported for project quests.
* FR-TEAM-05: Initial release uses manual team formation and skill tags; algorithmic matching is deferred.
* FR-TEAM-06: A member can leave a team; ownership transfer and orphaned-team handling are defined.
* FR-TEAM-07: Team submissions record each member's declared contribution; moderators/mentors can review contribution evidence.

## 6.9 Submissions, review, voting and results

* FR-SUB-01: A participant submits text, images, video links/files, project links and structured evidence against a specific quest.
* FR-SUB-02: Submissions have draft, submitted, needs-changes, approved, rejected, withdrawn and hidden states.
* FR-SUB-03: Moderators/organizers can request changes or reject with a reason and audit record.
* FR-SUB-04: Voting is configurable per quest: no vote (judge-only), community vote, or hybrid weighted judging. The default MVP mode is community vote after eligibility review.
* FR-SUB-05: A voter must be an eligible member under quest rules; no self-voting; unique database constraint prevents duplicate vote per voter/quest.
* FR-SUB-06: If vote changes are allowed, the latest vote is retained and changes are auditable until the deadline.
* FR-SUB-07: Vote totals are not exposed in a way that enables manipulation before close unless the quest explicitly chooses transparent live voting.
* FR-SUB-08: Winner calculation is deterministic, server-side, and idempotent; tie-break policy is locked before quest opens.
* FR-SUB-09: Results include ranking or outcome, explanation, judge notes if applicable and reward allocation.
* FR-SUB-10: Community votes are a preference signal, not proof that an impact claim is true; safety/quality verification remains separate.

## 6.10 Learning and Skill Paths

* FR-LEARN-01: Skill taxonomy includes areas such as software, design, electronics, research, communication, creative arts and local knowledge.
* FR-LEARN-02: A Skill Path is a sequence of learning objectives, curated resources, practice tasks, peer sessions and a final demonstration.
* FR-LEARN-03: Learning resources may be external links, uploaded documents or embedded videos where licensing permits.
* FR-LEARN-04: Practice quests can be linked to Skill Paths.
* FR-LEARN-05: Mentors can host sessions and provide feedback within an assigned Zone or path.
* FR-LEARN-06: Skill level is not automatically upgraded by watching content; verified skill badges require submitted work and review criteria.
* FR-LEARN-07: Resource creators must identify source/license where required; Zonbify does not rehost copyrighted course content without permission.
* FR-LEARN-08: Initial release provides curated paths and resource links, not a full course-authoring/LMS engine.

## 6.11 Quest games and community game events

Replaces the removed focus rooms (owner decision 2026-12-23). Focus rooms and room-scoped chat are not part of the product.

* FR-GAME-01: Platform admins can add, configure, enable/disable and order small single-player quest games (for example 2048, tic-tac-toe, sliding puzzle, memory match) with rules, difficulty/config and audit history.
* FR-GAME-02: Quest games are built in-app with vanilla web technology; no third-party game embeds, external scripts or runtime network calls are loaded.
* FR-GAME-03: Zone admins/leaders (and platform admins) can create community game events with game, Zone/audience, eligibility, start/end window with timezone, attempt limit, score submission window, tie-break and non-cash recognition.
* FR-GAME-04: Games are single-player only in the pilot; live multiplayer/head-to-head, chat, presence, matchmaking, paid entry and gambling are out of scope.
* FR-GAME-05: Game access and event participation are authorized server-side; inactive games cannot be scheduled and event windows are enforced on play and score submission.
* FR-GAME-06: Game sessions are created server-side with seed/attempt token; scores are validated server-side (recomputed from the move log where deterministic), bounded, rate-limited and idempotent. Clients never set scores, rewards or identities.
* FR-GAME-07: Best score is unique per (game event, user) with attempt limits; standings derive only from verified scores. Admin corrections require an audited adjustment reason and never silently rewrite finalized standings.
* FR-GAME-08: Gameplay is keyboard and touch accessible with focus-visible states, reduced-motion support, pause/restart and shared loading/empty/error/denied states; no camera, microphone or location permission prompts.
* FR-GAME-09: Reconnection, network loss, refresh and event closure have clear UX states without corrupting an in-progress or submitted run.
* FR-GAME-10: Game events and standings can be reported and moderated; no game lobby chat or live multiplayer exists in the pilot.

## 6.12 Feed, chat and notifications

* FR-COMM-01: Activity feed prioritizes Zone announcements, events, quest milestones, submissions, project updates and learning achievements.
* FR-COMM-02: Direct messaging is deferred until reporting, blocking, spam limits, message retention and moderation workflows are ready.
* FR-COMM-03: Zone discussion/comments are supported in the core release with rate limits and report controls.
* FR-COMM-04: Notifications are generated for invites, RSVP changes, quest deadlines, team activity, review requests, results, game event reminders/results and moderation actions.
* FR-COMM-05: Users can configure in-app and email notification preferences.
* FR-COMM-06: Notifications are persisted; realtime delivery is an enhancement, not the source of truth.
* FR-COMM-07: Email is transactional only in the first release (verification if needed, invitations, reminders, security notices).

## 6.13 XP, badges, reputation and portfolio

* FR-GROW-01: XP is recorded as immutable ledger transactions with source, reason, amount, actor/system and idempotency key.
* FR-GROW-02: XP may be awarded for approved quest completion, reviewed contribution, helpful collaboration, learning demonstration and verified event participation.
* FR-GROW-03: No XP for raw likes, spam, self-votes, repeated low-effort posts or purchases.
* FR-GROW-04: Badges have criteria, version, evidence requirements and award history.
* FR-GROW-05: Portfolio entries link to project/quest evidence and specify individual contribution.
* FR-GROW-06: Leaderboards can be personal, Zone, team or seasonal; use contribution quality and verified completion, not only votes or volume.
* FR-GROW-07: Rewards are non-cash digital recognition in MVP. Physical/sponsor prizes require a named provider, confirmed terms and fulfillment tracking.
* FR-GROW-08: Result finalization and reward issuance occur transactionally or through an idempotent job to prevent duplicate awards.

## 6.14 Trust, safety and moderation

* FR-SAFE-01: Users can report profiles, Zones, messages/comments, activities, quests, quest game events and submissions with reason and optional evidence.
* FR-SAFE-02: Users can block another user; blocked users cannot initiate contact or see private profile/activity information where technically feasible.
* FR-SAFE-03: Users can mute Zones and hide content categories.
* FR-SAFE-04: Moderators can hide content, warn, remove members and temporarily restrict Zone participation within their scope.
* FR-SAFE-05: Platform moderators can suspend accounts, remove content, restrict discovery and escalate serious safety issues.
* FR-SAFE-06: All privileged moderation actions are recorded in immutable audit logs with actor, target, reason and timestamp.
* FR-SAFE-07: Provide an appeal route and avoid exposing reporter identity to reported users except where legally required.
* FR-SAFE-08: Safety guidance is shown before location-based/offline quests and events.
* FR-SAFE-09: Ban unsafe quest types and instructions including trespass, dangerous stunts, unqualified electrical/structural repairs, harassment, stalking, weapon use and unauthorized public infrastructure modification.
* FR-SAFE-10: Launch recommendation: 18+ only to reduce child-safety complexity; age eligibility must be enforced and policy reviewed before launch. This is not a substitute for legal advice.
* FR-SAFE-11: Provide emergency disclaimer: Zonbify is not an emergency service; users should contact local emergency services for immediate danger.
* FR-SAFE-12: Publish community standards, privacy notice, terms, reporting policy, retention policy and contact channel before public launch.

## 6.15 Platform administration

* FR-ADMIN-01: Admin dashboard provides user/Zone/content lookup, report queue, sanctions, appeal queue, audit log and service health.
* FR-ADMIN-02: Admin routes require separate role checks, MFA where available and least-privilege access.
* FR-ADMIN-03: Admins can manage categories, badge definitions, quest templates, feature flags and global announcement banners.
* FR-ADMIN-04: Admins can review spam/abuse metrics and rate-limit events.
* FR-ADMIN-05: No admin action may silently change finalized quest results or reward ledger entries; corrections require reversal/adjustment transactions and audit reasons.

# 7. Real-time architecture: WebSocket, WebRTC and fallback

## 7.1 Which technology does what?

|  |  |  |
| --- | --- | --- |
| **Technology** | **Use in Zonbify** | **Decision** |
| **HTTP/REST or Next.js Route Handlers** | Profiles, Zones, quests, events, submissions, votes, settings and durable mutations | Primary application API. |
| **PostgreSQL** | Persistent source of truth for users, membership, content, messages, game session/score state, votes and rewards | Required. |
| **WebSocket** | Bidirectional chat, presence, typing and collaboration events | Add when chat/presence ships. Do not store durable state only in process memory. |
| **SSE / polling** | One-way notifications or simple live updates | Acceptable lower-complexity fallback for early releases. |
| **WebRTC** | Live audio, video and screen sharing | Use managed SFU/provider (e.g. LiveKit) in later release. |
| **STUN/TURN** | Connectivity traversal/relay for WebRTC | Provider-managed; do not run a custom TURN fleet initially. |

## 7.2 Recommended solo-developer approach

1. Release 1: no live media. Quest games are single-player, use normal HTTP with server-created sessions and verified score submission, and optional SSE/polling only for simple updates.
2. Release 2: add managed realtime presence/chat provider OR a small WebSocket endpoint with durable messages in PostgreSQL and external pub/sub/Redis if cross-instance fan-out is needed.
3. Release 2/3: if live audio/video is ever introduced, add LiveKit Cloud and generate short-lived media session tokens server-side only after checking user and session permissions. The app does not implement its own SFU/TURN infrastructure.
4. Never put provider API secrets in browser code. Never trust a client-supplied session name, role or participant identity without server verification.
5. Build reconnect and replay: clients reconnect with last event/message cursor; missed messages are fetched from durable storage.
6. Set quotas, session capacity, per-user connection limits and provider usage alerts before public enablement.

Vercel's current documentation states that WebSockets are supported on Functions with Fluid compute, but connections are pinned to an instance, can close at function duration limits, and shared session/presence state must live outside process memory. This makes managed realtime or a carefully designed external pub/sub layer preferable for a solo developer. See the Vercel WebSockets documentation in References.

## 7.3 Realtime event model

* chat.message.created, chat.message.edited, chat.message.deleted (later release)
* game.event.started, game.event.ended, game.score.verified, game.standings.updated
* quest.submission.created, quest.review.updated, quest.result.finalized
* All events carry event\_id, resource\_id, actor\_id, created\_at, schema\_version and authorization context; clients must treat events as hints and re-fetch authoritative state when needed.

# 8. System architecture and technology stack

## 8.1 Architecture style

Use a modular monolith in one Next.js App Router repository. Keep domain modules separated in code and database, but avoid microservices until a measured scaling or operational reason exists.

|  |  |  |
| --- | --- | --- |
| **Layer** | **Recommended technology** | **Purpose / constraints** |
| **Web application** | Next.js App Router + TypeScript | Responsive UI, server rendering, route handlers, server actions where appropriate. |
| **UI system** | Tailwind CSS + shadcn/ui + accessible primitives | Consistent, polished, responsive components. |
| **Forms/validation** | React Hook Form + Zod | Client and server validation; server validation is authoritative. |
| **Authentication** | Auth.js + Google OAuth | Use minimal scopes; secure cookies and verified identity. |
| **Database** | Neon PostgreSQL + `pg` driver | Relational source of truth; no Prisma per existing project direction. |
| **Spatial queries** | PostGIS if supported on selected Neon plan/extension; otherwise indexed geography/geohash or bounded lat/lng queries | Nearby search and radius filters; confirm extension availability before migration. |
| **Media** | Cloudinary | Images and video uploads, transformations and CDN delivery; enforce signed upload policies and quotas. |
| **Maps** | Leaflet + OpenStreetMap-compatible tile provider | Map UI. Do not assume OSM Foundation public tile servers are an unlimited production tile API. |
| **Geocoding** | Provider adapter; manual city selection fallback | Do not make public Nominatim a high-volume autocomplete backend; comply with policy or use a suitable provider. |
| **Email** | Resend or equivalent transactional email provider | Invitations, reminders, security and account emails; queue/retry and respect quotas. |
| **Realtime** | Managed realtime provider initially; Vercel WebSockets + external pub/sub only if needed | Presence/chat events; durable state remains in PostgreSQL. |
| **Audio/video** | LiveKit Cloud or equivalent managed WebRTC SFU | Later release; provider usage costs must be monitored. |
| **Hosting** | Vercel for Next.js | Preview deployments and production deployment; environment separation. |
| **Monitoring** | Provider logs + Sentry or equivalent error tracking | Errors, performance, abuse and quota alerts; avoid logging sensitive data. |

## 8.2 High-level request flow

Browser → CDN/Next.js → Auth.js session validation → server-side domain service → authorization policy → PostgreSQL / media provider / map provider / realtime provider. External callbacks and webhooks enter dedicated verified endpoints. PostgreSQL remains the source of truth for durable business state.

## 8.3 Code organization

src/
 app/
 (marketing)/
 (auth)/
 (app)/
 home/
 radar/
 zones/[slug]/
 quests/
 activities/
 learn/
 games/
 inbox/
 profile/
 settings/
 api/
 auth/[...nextauth]/
 v1/
 webhooks/
 components/
 ui/
 layout/
 maps/
 forms/
 modules/
 auth/
 users/
 zones/
 discovery/
 activities/
 problems/
 quests/
 teams/
 submissions/
 voting/
 learning/
 games/
 messaging/
 rewards/
 moderation/
 notifications/
 lib/
 db/
 env/
 auth/
 permissions/
 rate-limit/
 storage/
 email/
 realtime/
 observability/
 db/
 migrations/
 seeds/
 tests/
 unit/
 integration/
 e2e/

Keep business logic out of React components. Route handlers and server actions call domain services. All domain services use a server-only data-access layer. Avoid exposing database rows or provider credentials to client components.

# 9. Data model and database requirements

The following is a logical schema baseline. Exact column types, indexes, constraints and migrations are implementation tasks. Use UUID primary keys, timestamptz for instants, explicit timezone identifiers for event display, created\_at/updated\_at, and soft deletion only where justified.

|  |  |  |
| --- | --- | --- |
| **Domain** | **Tables (minimum logical entities)** | **Key relationships / rules** |
| **Identity** | users, accounts, sessions, user\_interests, skills, user\_skills, user\_privacy\_settings | Auth provider account maps to one user; username unique; profile visibility controlled. |
| **Zones** | zones, zone\_members, zone\_invites, zone\_rules, zone\_roles | Zone persists independently of quests; unique membership per user/Zone; role scoped to Zone. |
| **Discovery** | user\_location\_preferences, zone\_locations, activity\_locations, saved\_places | Do not persist exact user location unless essential and consented; store coarse location or derived area. |
| **Problems** | problems, problem\_comments, problem\_supports, problem\_status\_history | Problem belongs to Zone; conversion links to quests; state changes audited. |
| **Activities** | activities, activity\_rsvps, activity\_waitlist, activity\_attendance | Activity belongs to Zone/host; RSVP unique per user/activity; venue visibility controlled. |
| **Quests** | quests, quest\_instances, quest\_participants, quest\_dependencies | Recurring template separated from quest instance; submission/vote deadlines explicit. |
| **Teams** | teams, team\_members, team\_invitations, team\_tasks | Team may be attached to quest/project; membership uniqueness and capacity constraints. |
| **Submissions** | quest\_submissions, submission\_assets, submission\_reviews | Submission belongs to quest and participant/team; immutable submission snapshots/versioning. |
| **Voting** | votes, vote\_eligibility\_snapshots, quest\_results, result\_adjustments | Unique voter per quest; no self-vote server check; finalized result immutable except audited adjustment. |
| **Learning** | skill\_paths, skill\_path\_steps, learning\_resources, user\_path\_progress, mentor\_sessions, skill\_reviews | Evidence-backed badge; content source/licensing metadata. |
| **Quest games** | games, game\_events, game\_sessions, game\_scores | Admin-curated single-player games; verified scores only in standings; unique best score per event/user; event access checked server-side. |
| **Communication** | zone\_posts, comments, messages (later), message\_reports | Message retention, moderation and blocking requirements before direct messaging. |
| **Growth** | xp\_transactions, badges, badge\_awards, portfolio\_items, leaderboard\_snapshots | XP ledger immutable; unique idempotency key for each award. |
| **Safety** | reports, moderation\_cases, moderation\_actions, blocks, mutes, appeals, audit\_logs | Audit logs append-only; restrict access to reporter and case data. |
| **Platform** | notifications, notification\_preferences, feature\_flags, webhook\_events, job\_outbox | Webhook idempotency; retryable outbox for async tasks. |

## 9.1 Critical constraints and indexes

* Unique: users.username; (zone\_id,user\_id) membership; (activity\_id,user\_id) RSVP; (quest\_id,user\_id) participation where rules require; (quest\_id,voter\_id) vote; (game\_event\_id,user\_id) best game score; XP idempotency\_key; provider event ID for webhook deduplication.
* Check constraints: capacity >= 0; start\_at < end\_at; submission\_deadline <= review/vote windows as defined; game scores within configured bounds; XP amount within configured bounds; visibility enum valid.
* Foreign keys should prevent orphaned membership, votes, submissions and reward records. Define deletion policy explicitly.
* Spatial indexes for geography/geometry columns; B-tree indexes for status/date/foreign keys; partial indexes for active/public discovery.
* Pagination must be cursor-based for feeds, messages and discovery results; avoid unbounded queries.
* Use transactions for join/leave capacity races, voting, result finalization and XP awards.
* Use an outbox/job table for notifications and provider side effects; do not send email inside a critical DB transaction.
* Do not store derived leaderboards as the sole source of truth; compute from XP ledger or refreshable snapshots.

## 9.2 Quest finalization transaction

1. Lock quest instance and verify it is in the correct lifecycle state and deadline has passed.
2. Freeze eligible submissions and votes according to stored eligibility rules.
3. Calculate result deterministically on the server.
4. Insert quest\_results with a unique quest\_id constraint.
5. Insert XP ledger transactions with deterministic idempotency keys.
6. Insert badge awards where criteria are met.
7. Update quest lifecycle to finalized and write audit record.
8. Enqueue notifications via outbox; workers deliver and mark success/retry.
9. If any required DB operation fails, rollback the transaction; retries must not duplicate awards.

# 10. API and integration requirements

Use versioned route handlers under `/api/v1`. All write endpoints require authenticated session, CSRF-safe request handling where applicable, schema validation, authorization, rate limiting and audit logging for privileged actions.

|  |  |  |
| --- | --- | --- |
| **Resource** | **Representative endpoints** | **Purpose** |
| **Auth/profile** | GET/PATCH /api/v1/me; GET /api/v1/users/{username} | Current profile and public profile view. |
| **Zones** | GET/POST /api/v1/zones; GET/PATCH/DELETE /api/v1/zones/{slug}; POST /join; POST /leave; POST /members/{id}/role | Zone discovery and lifecycle. |
| **Radar** | GET /api/v1/discovery?lat=&lng=&radius=&kind=; GET /api/v1/locations/search | Bounded nearby discovery; manual city search. |
| **Problems** | GET/POST /api/v1/zones/{id}/problems; POST /api/v1/problems/{id}/comments; POST /status | Problem board and review. |
| **Activities** | GET/POST /api/v1/activities; POST /{id}/rsvp; DELETE /{id}/rsvp; POST /{id}/attendance | Event lifecycle and attendance. |
| **Quests** | GET/POST /api/v1/zones/{id}/quests; GET/PATCH /api/v1/quests/{id}; POST /join; POST /leave | Quest creation and participation. |
| **Teams** | POST /api/v1/quests/{id}/teams; POST /api/v1/teams/{id}/invite; POST /join-request | Team formation. |
| **Submissions** | POST /api/v1/quests/{id}/submissions; PATCH /api/v1/submissions/{id}; POST /review | Evidence and review. |
| **Voting** | POST /api/v1/quests/{id}/votes; DELETE /api/v1/quests/{id}/votes/{submissionId} | Eligible voting; no client-calculated results. |
| **Learning** | GET/POST /api/v1/skill-paths; POST /api/v1/paths/{id}/progress; POST /api/v1/skill-reviews | Skill paths and evidence. |
| **Quest games** | GET/POST /api/v1/games (admin); GET/POST /api/v1/game-events; POST /api/v1/game-events/{id}/sessions; POST /api/v1/game-sessions/{id}/score | Admin game catalog, community game events, play sessions and verified score submission. |
| **Reports** | POST /api/v1/reports; GET /api/v1/moderation/queue; POST /api/v1/moderation/cases/{id}/action | Trust and safety workflows. |
| **Notifications** | GET /api/v1/notifications; POST /api/v1/notifications/{id}/read; PATCH /api/v1/notification-preferences | In-app notification lifecycle. |
| **Uploads** | POST /api/v1/uploads/signature; POST /api/v1/uploads/complete | Secure signed media uploads and asset association. |

## 10.1 API conventions

* JSON request/response; consistent error envelope with machine-readable code, safe message and request ID.
* Use HTTP status codes correctly; 401 unauthenticated, 403 unauthorized, 404 unavailable/not visible, 409 conflict, 422 validation failure, 429 rate limited.
* Use cursor pagination with stable sort keys.
* Use idempotency keys for actions that can be retried (votes, result finalization, payments if ever introduced, webhook processing).
* Never trust user\_id, role, Zone ID access, game session ID, score or reward values supplied by client without server-side verification.
* Publish OpenAPI specification once route set stabilizes; keep API versioning and migrations backward compatible.

# 11. External APIs, services and free-tier strategy

The product must be usable on a near-zero cash budget during development and a small pilot. 'Free' means using current provider free allowances and keeping optional features disabled—not guaranteed free forever, unlimited or production-SLA infrastructure. Recheck all quotas, terms and prices before launch.

|  |  |  |  |
| --- | --- | --- | --- |
| **Service** | **Purpose** | **MVP decision** | **Important caveat** |
| **Vercel** | Next.js hosting and preview deployments | Use for app hosting | Free/Hobby eligibility and production/commercial terms must be checked; upgrade when required. WebSocket support exists but has connection lifecycle and memory costs. |
| **Neon** | PostgreSQL database | Use existing pg-based stack | Free tier has quotas; monitor compute, storage and egress. Free tier is suitable for early pilots, not a production SLA. |
| **Auth.js + Google OAuth** | Login | Use | Configure consent screen, authorized domains and exact redirect URIs. Request only identity scopes. |
| **Cloudinary** | Images/video assets | Use signed upload flow | Current free plan is credit-based; monitor transformations, storage and bandwidth. Keep strict size/type limits. |
| **Leaflet** | Map UI library | Use | Leaflet is not a tile provider; configure a tile provider and attribution. |
| **OpenStreetMap data** | Map data | Use via compliant tile provider | OSMF public tile servers are best-effort and not an unlimited production tile service; comply with attribution, caching and usage policy. |
| **Geocoding provider** | Convert city/address search to coordinates | Adapter interface; manual city selection fallback | Public Nominatim has strict usage limits and no bulk/autocomplete-at-scale guarantee; use a suitable provider or self-host when needed. |
| **Resend** | Transactional email | Optional at pilot | Free plan currently lists 3,000 emails/month and 100/day; provider terms and domain verification apply. |
| **Managed realtime** | Presence/chat events | Defer until needed; evaluate provider quotas | Realtime messages and peak connections can create costs; avoid building live chat into launch if no budget. |
| **LiveKit Cloud** | WebRTC audio/video/screen share | Later release; feature flag | Pricing and free allowances can change; never promise unlimited free calls. Self-hosting media adds significant ops burden. |
| **Sentry or equivalent** | Error monitoring | Use free allowance if suitable | Do not send sensitive personal data, tokens, message bodies or exact location in telemetry. |

## 11.1 Map and geocoding rules

* Keep map provider configuration behind an adapter so tiles/geocoding can be changed without rewriting product logic.
* Always show required map data attribution.
* Do not issue bulk geocoding requests for every profile or every map pan.
* Cache geocoding results where provider terms permit; debounce user-triggered searches.
* Do not use the OSM Foundation public tile server as a free commercial CDN. Select a provider with terms suitable for actual usage or operate a compliant alternative.
* Use manual city/area selection so location discovery still works if geolocation or geocoding provider is unavailable.

## 11.2 Environment variables

# .env.example — placeholders only; never commit real secrets
NODE\_ENV=development
NEXT\_PUBLIC\_APP\_URL=http://localhost:3000
APP\_URL=http://localhost:3000

# Auth.js / Google OAuth
AUTH\_SECRET=
AUTH\_GOOGLE\_CLIENT\_ID=
AUTH\_GOOGLE\_CLIENT\_SECRET=
AUTH\_GOOGLE\_REDIRECT\_URI=

# Neon PostgreSQL (server-only)
NEON\_DATABASE\_URL=
NEON\_DATABASE\_URL\_UNPOOLED=
TEST\_DATABASE\_URL=

# Cloudinary (server-only secrets; public cloud name may be exposed if needed)
CLOUDINARY\_CLOUD\_NAME=
CLOUDINARY\_API\_KEY=
CLOUDINARY\_API\_SECRET=

# Email (optional)
RESEND\_API\_KEY=
EMAIL\_FROM=

# Maps (only expose keys intended for browser use)
NEXT\_PUBLIC\_MAPTILER\_KEY=
GEOCODING\_PROVIDER=geoapify
GEOCODING\_API\_KEY=

# Realtime (later release)
REALTIME\_PROVIDER=
REALTIME\_APP\_ID=
REALTIME\_API\_KEY=
REALTIME\_API\_SECRET=

# LiveKit (later release; secrets server-only)
LIVEKIT\_URL=
LIVEKIT\_API\_KEY=
LIVEKIT\_API\_SECRET=

# Monitoring
SENTRY\_DSN=
NEXT\_PUBLIC\_SENTRY\_DSN=

# Security / operational configuration
CRON\_SECRET=
WEBHOOK\_SIGNING\_SECRET=
RATE\_LIMIT\_BACKEND\_URL=
FEATURE\_REALTIME\_CHAT=false
FEATURE\_LIVE\_ROOMS=false # legacy; focus rooms dropped, live media is later release
FEATURE\_PEOPLE\_RADAR=false

Rules: only variables prefixed `NEXT\_PUBLIC\_` are bundled for browser use. Never prefix database URLs, OAuth secrets, Cloudinary API secret, email keys, LiveKit secret or webhook secrets with `NEXT\_PUBLIC\_`. Maintain separate development, preview and production values. Validate env at startup with Zod and fail fast when a required production variable is missing.

## 11.3 API key setup checklist

1. Create Google Cloud project; configure OAuth consent screen; add exact authorized JavaScript origins and redirect URIs for local, preview and production; store client secret only on server.
2. Create Neon project and least-privilege database role; use pooled connection string for serverless workloads if recommended by provider; run migrations.
3. Create Cloudinary account; configure allowed upload formats, maximum file size, signed upload presets and allowed transformations.
4. Choose map tile provider; set attribution and domain restrictions for any browser-visible map key.
5. Choose geocoding provider or ship manual city selector first.
6. Configure transactional email domain and DNS records; use verified sender.
7. Configure monitoring project and scrub PII from event payloads.
8. Only when enabling realtime: configure provider, authorized origins, token endpoint and quotas.
9. Only when enabling video (later release): configure LiveKit project, webhook signature verification and server-generated short-lived media session tokens.

# 12. Security, privacy and legal requirements

## 12.1 Security baseline

* HTTPS everywhere; secure cookies; strict session configuration; rotate secrets on compromise.
* Server-side authorization for every read/write involving private Zones, members, submissions, game event/session access, messages and moderation.
* Use parameterized SQL through `pg`; never concatenate untrusted SQL fragments.
* Validate every request with Zod on the server; client validation is usability only.
* Apply rate limits to login/callback flows, username changes, Zone creation, invites, comments, reports, votes, uploads, geocoding, game sessions and game score submissions.
* CSRF protection for state-changing cookie-authenticated requests; safe CORS policy; validate Origin where appropriate.
* Use CSP, HSTS, frame protections, MIME sniffing protections, Referrer-Policy and restrictive Permissions-Policy.
* Protect against XSS: escape user content, sanitize any allowed rich text, disallow arbitrary HTML and dangerous embeds.
* Prevent IDOR: test that changing a resource ID never grants access to another user's private object.
* Keep secrets out of logs, source control, client bundles and error messages.
* Use dependency scanning, lockfile, automated updates and regular security review.

## 12.2 Upload security

* Allowlist image/video types required by product; validate file signature and actual decoded type, not only extension or Content-Type.
* Enforce size, duration, dimensions and per-user quotas before upload and after provider callback.
* Use signed direct-to-provider uploads; server verifies user, resource permission and upload intent before issuing signature.
* Generate opaque asset identifiers; do not trust client-supplied public IDs or folder paths.
* Associate each asset with an authorized owner and parent resource; check access on retrieval where media is private.
* Strip EXIF metadata, especially GPS coordinates, from public images where possible.
* Do not accept arbitrary executables, archives or office files in MVP.
* Support abuse reporting and takedown of uploaded content.

## 12.3 Location privacy

* Browser geolocation permission is requested only after explaining the benefit.
* Use one-shot location for search; no background or continuous tracking.
* Round or convert coordinates to coarse area before storage/display where possible.
* Do not reveal home/work coordinates, user movement history or precise distance that could enable triangulation.
* People discovery is opt-in and can be paused immediately.
* Venue exactness is access-controlled; organizers must not publish private homes as public meeting points by default.
* Provide location data deletion/reset and document retention period.

## 12.4 India and other applicable privacy law

The initial pilot is expected to serve users in India. The implementation must be reviewed against the Digital Personal Data Protection Act, 2023, the Digital Personal Data Protection Rules, 2025, their commencement/enforcement timeline and any applicable amendments or sector-specific rules in force at launch. Do not assume all provisions commence simultaneously. Provide clear notice, purpose limitation, data minimization, consent/withdrawal mechanisms where required, security safeguards, grievance/contact route, retention/deletion handling and processor/vendor review. Obtain qualified legal advice before public launch, especially for age eligibility, location data, moderation, international transfers and user-generated content.

The initial product recommendation is adults-only (18+) to reduce child-safety complexity. If minors are later permitted, stop and redesign onboarding, parental consent/verification, profiling, targeted advertising, location, messaging and safety operations to meet applicable law. Do not simply change the age checkbox.

## 12.5 Operational safety

* Publish terms, privacy notice, community guidelines, acceptable use rules and event safety policy.
* Have a named support/reporting channel and a documented response workflow before inviting strangers to meet offline.
* Prioritize reports involving threats, stalking, doxxing, sexual harassment, minors, self-harm or imminent physical danger.
* Use public/approved venues and group activities for early offline pilots; make exact venue disclosure conditional where appropriate.
* Do not promise that attendance, identity or a venue is verified unless a specific verification process exists.
* Provide appeals and proportional sanctions; preserve evidence securely and restrict access.

# 13. Reliability, performance and accessibility

## 13.1 Non-functional requirements

|  |  |  |
| --- | --- | --- |
| **ID** | **Requirement** | **Acceptance target for pilot** |
| **NFR-PERF-01** | Core navigation and common pages | Aim for LCP ≤ 2.5s on representative mid-range mobile/network conditions; measure real users. |
| **NFR-PERF-02** | API latency | Aim for p95 < 500ms for ordinary indexed reads, excluding external provider latency; optimize based on telemetry. |
| **NFR-AVAIL-01** | Availability | Best-effort pilot availability; publish status/maintenance expectations. Do not claim an SLA on free tiers. |
| **NFR-SEC-01** | Authorization | All protected operations verified server-side; zero known cross-user/Zone access bypasses at release. |
| **NFR-PRIV-01** | Location | No public exact user location; geolocation is optional and revocable. |
| **NFR-ACC-01** | Accessibility | WCAG 2.2 AA target for primary flows. |
| **NFR-RES-01** | Recovery | Automated database backup/snapshot plan and documented restore test before public launch. |
| **NFR-OBS-01** | Observability | Error tracking, structured logs, health check and quota alerts configured. |
| **NFR-MAINT-01** | Maintainability | One deployable app; migrations; typed domain boundaries; automated tests; no microservices at launch. |

## 13.2 Performance practices

* Use server components for data-heavy initial rendering where appropriate; use client components only for interactivity.
* Paginate all feeds, search results, member lists and submissions.
* Use image resizing/CDN transformations; lazy-load noncritical media.
* Use database indexes and inspect slow queries; avoid N+1 access patterns.
* Cache public read-only Zone metadata carefully; never cache private data across users.
* Use background jobs/outbox for email, notifications, media processing and recurring quest generation.
* Set upload quotas and avoid autoplaying large video files.

## 13.3 Accessibility

* All core actions usable by keyboard; focus order is logical and visible.
* Form errors are associated with inputs and announced to assistive technology.
* Map has a fully usable list alternative; map pins are not the only way to access nearby items.
* Do not rely on color alone for quest state, badges or safety warnings.
* Provide captions/transcripts for hosted learning media where available; live captions are a later enhancement.
* Respect prefers-reduced-motion and avoid flashing/high-motion effects.

# 14. Monetization and business model

The core community experience should remain free: create/join basic Zones, discover opportunities, join ordinary quests, play community quest games, submit work, vote under rules and earn XP/badges. Revenue should come from optional organizational value and services, never from selling competitive advantage.

|  |  |  |  |
| --- | --- | --- | --- |
| **Revenue stream** | **Customer / payer** | **What may be paid** | **Guardrails** |
| **Zone Pro** | Clubs, colleges, makerspaces, NGOs | Advanced member/admin tools, analytics, private program management, event operations, branded Zone pages | Basic community must remain usable free; no paid reach that corrupts discovery. |
| **Organization plans** | Institutions and companies | Managed private Zones, SSO later, admin controls, reporting and program dashboards | Clear data ownership, privacy terms and export capability. |
| **Sponsored quests** | Companies, foundations, local institutions | Prize funding, challenge sponsorship, materials or project grants | Sponsor disclosure; no hidden influence over votes; sponsor cannot buy winner status. |
| **Workshops and mentorship** | Learners or institutions | Paid expert-led sessions, workshops and mentor services | Transparent price, cancellation/refund terms, revenue-share terms and quality controls. |
| **Premium individual plan (later)** | Power users | Advanced portfolio customization, private game event features or personal analytics | No pay-to-win, no voting boosts, no XP purchase, no hidden ranking advantage. |
| **Recruiting / opportunity partnerships (later)** | Employers and organizations | Opt-in access to portfolios or challenge programs | Explicit user consent; no sale of private profile/location data. |

## 14.1 Free-first policy

* No charge to create a basic Zone during the pilot.
* No payment required to participate in ordinary quests or earn digital rewards.
* No sale of votes, leaderboard placement, XP or badges.
* No forced ads in safety-critical, study or moderation flows.
* Do not launch payment processing until refund, tax, invoice, fraud, dispute and legal requirements are understood.

## 14.2 Validation before monetization

Do not build a subscription billing system before there is evidence of repeated use. First validate that Zone leaders need recurring operations, colleges want structured programs, and sponsors will fund well-defined quests. Interview at least 10 prospective organizers and run a pilot with 3–5 active Zones before choosing pricing.

# 15. Analytics and product success metrics

## 15.1 North-star metric

Weekly Active Contributors (WAC): unique users who complete a meaningful action in a week—attend a session, contribute to a project, submit evidence, complete a learning step, host an activity, review work or help a team. Do not count passive opens as contribution.

## 15.2 Funnel and health metrics

|  |  |  |
| --- | --- | --- |
| **Stage** | **Metric** | **What it tells us** |
| **Activation** | New users joining a relevant Zone or first activity within 7 days | Whether onboarding and discovery produce a useful first action. |
| **Contribution** | Joined quest → valid submission conversion | Whether quests are clear and achievable. |
| **Retention** | Users who complete a second meaningful action without personal reminder | Whether the product creates repeat value. |
| **Community health** | Active Zones with at least one event/quest/game event per week | Whether Zones are alive, not empty directories. |
| **Learning** | Skill Path step completion and reviewed evidence | Whether learning produces demonstrable progress. |
| **Collaboration** | Team quests with contributions from 2+ members | Whether people actually work together. |
| **Safety** | Report volume, response time, repeat offender rate, appeal overturn rate | Whether safety operations are effective and fair. |
| **Quality** | Quest completion, evidence acceptance, cancellation and no-show rates | Whether activities and quests are well designed. |
| **Business** | Organizer retention, paid pilot interest, sponsor renewal intent | Whether future monetization has a real buyer. |

Pilot targets are hypotheses, not promises: launch with 3–5 seeded Zones, 30–50 invited participants, a calendar of real activities and at least 3 complete quest cycles. A second meaningful action without manual prompting is a stronger early signal than signup count. Track qualitative interviews alongside analytics.

# 16. Release plan and solo-developer scope

## Release 0 — Foundation / internal alpha

* Repository, design system, responsive shell and accessibility primitives.
* Google sign-in, profiles, onboarding, interests and skills.
* Neon schema/migrations, authorization layer, error monitoring and CI.
* Static/manual city selector; privacy settings; public marketing pages.

## Release 1 — Core Zonbify pilot

* Create/join Zones, roles and Zone pages.
* Zone Radar with map/list discovery for Zones and activities; optional one-shot location.
* Activities/meetups with RSVP, capacity and safe venue visibility.
* Problem board and leader conversion to quests.
* Individual/team quests, manual teams, submissions, evidence review and community voting.
* XP ledger, badges, basic portfolio and leaderboards.
* Basic notifications, report/block/mute, moderation queue and admin tools.
* Admin-curated single-player quest games and community game events with server-verified scores; no live media.
* Terms, privacy, safety policy, deletion/export path, backup and restore runbook.

## Release 2 — Learning and realtime collaboration

* Skill Paths, curated resources, practice quests and mentor reviews.
* Zone discussion improvements and managed realtime presence/chat.
* Multiplayer/head-to-head quest games, game chat and seasonal game championships (single-player quest game events remain the pilot scope).
* Optional LiveKit audio/video/screen sharing behind feature flag and usage limits.
* Email reminders, waitlists and recurring quest instances.

## Release 3 — Growth and business

* Cross-Zone quests and Impact Chains.
* Skill-based team recommendations and AI quest co-pilot with human approval.
* Organization/Zone Pro features, sponsor quest workflow and analytics.
* Advanced portfolio, opportunities and seasonal Zone championships.
* Premium features only after validation; no pay-to-win mechanics.

## 16.1 Solo-developer implementation rules

* Ship one modular Next.js application and one PostgreSQL database first.
* Prefer managed services over operating Redis, WebRTC SFU, TURN, mail servers or map infrastructure.
* Do not build direct messages, live video, payments, AI or complex matching before core usage is validated.
* Use feature flags to keep incomplete/expensive modules disabled.
* Write migrations and tests before adding schema-dependent UI.
* Use seeded demo data only in demo/staging; production must clearly distinguish seeded content from real users.
* Document service quotas and a cost ceiling; alert before hitting limits.
* Have a rollback plan for every database migration and production deployment.

# 17. Testing and acceptance criteria

## 17.1 Required test layers

* Unit tests: permissions, quest lifecycle, XP calculations, vote eligibility, tie-break rules, location rounding and privacy policies.
* Integration tests: DB constraints, transactions, OAuth callback handling, signed uploads, webhook verification and notification outbox.
* End-to-end tests: onboarding, create/join Zone, RSVP, problem→quest conversion, team join, submit, review, vote, result and reward.
* Security tests: IDOR, role escalation, CSRF, XSS, SQL injection, rate limits, upload spoofing, private Zone leakage and location inference.
* Accessibility tests: keyboard-only flows, screen-reader labels, focus management, contrast and reduced motion.
* Resilience tests: provider timeout, email failure, media upload failure, DB unavailable, duplicate webhook, reconnect and retry.
* Mobile tests: narrow viewport, touch targets, permission denied, low bandwidth and orientation changes.

## 17.2 MVP acceptance criteria

1. A new user can sign in, complete onboarding and browse public Zones without granting location permission.
2. A user can create a Zone, define visibility/join policy and appoint a moderator.
3. A user can discover nearby Zones and activities using manual city selection or opt-in one-shot geolocation; map list view remains available.
4. A member can propose a problem; a leader can convert it into a quest with rules, dates and rewards.
5. A member can join a quest, create/join a team where allowed and submit evidence.
6. A moderator can review a submission; eligible members can vote without self-voting or duplicate votes.
7. Quest finalization is server-side, repeatable without duplicate results/XP, and generates an auditable result.
8. A user can earn XP and badges from defined actions and see the source in activity history.
9. A member can play an admin-added single-player quest game in a community game event, with a server-verified score and event standings.
10. A user can block/report another user and moderators can process a report with audit history.
11. Exact user location is never exposed in public profile, discovery result or map response.
12. All primary flows work on mobile and desktop; errors, empty states and permission denials are handled.
13. Production secrets are not present in source control or client bundle; backup and restore test is documented.

# 18. Deployment, operations and production readiness

## 18.1 Environments

|  |  |  |
| --- | --- | --- |
| **Environment** | **Purpose** | **Rules** |
| **Local** | Developer workstation | Local env file, local/test DB, fake email provider where possible; never use production secrets. |
| **Preview / staging** | PR and release validation | Separate OAuth callback URLs, database branch/project, Cloudinary folder/preset and test data. |
| **Production** | Real users | Dedicated secrets, restricted admin access, backups, monitoring, domain, legal pages, quotas and incident process. |

## 18.2 CI/CD checklist

* Pull request: lint, typecheck, unit tests, integration tests where feasible, build and dependency/security checks.
* Database migrations run as a controlled deployment step; no automatic destructive schema changes on every request.
* Preview deployment uses isolated data and secrets.
* Production deployment requires successful checks and a rollback plan.
* After deployment: smoke-test login, profile, Zone discovery, quest read, report action and health endpoint.
* Keep database migration backward-compatible: deploy additive schema first, then code, then cleanup in a later release.

## 18.3 Backups and recovery

* Configure database snapshots/backup appropriate to the selected plan; do not assume free tier provides sufficient point-in-time recovery.
* Export critical configuration and badge/quest templates separately.
* Test restoration to a separate database before launch and periodically thereafter.
* Document RPO/RTO goals appropriate to a small pilot; do not claim enterprise recovery objectives without infrastructure to support them.
* Store media provider asset IDs and maintain a process for export/backup if the service is discontinued.

## 18.4 Incident response

1. Detect: monitoring alert, user report or provider notification.
2. Contain: disable affected feature via flag, revoke compromised key/session, restrict abusive account or stop risky activity.
3. Preserve: collect minimal relevant logs/audit records; restrict access.
4. Resolve: patch, rotate secrets, restore data or remove unsafe content.
5. Communicate: notify affected users/regulators where required by law and policy.
6. Review: document cause, impact, remediation and prevention.

## 18.5 Production launch gate

* Domain, HTTPS, OAuth production credentials and callback URLs verified.
* Terms, privacy, community standards, safety policy and contact/report route published.
* Age eligibility and location privacy behavior tested.
* All core role checks and access-control tests pass.
* Upload restrictions and media privacy tested.
* DB backup and restore test completed.
* Monitoring, alerting, rate limits and quota ceilings configured.
* Moderation staffing/response owner identified; do not open public discovery without a report-response plan.
* Seed Zones, leaders, events and quests are active; empty discovery is avoided.
* Known limitations and provider dependencies documented.

# 19. Risks, assumptions and open decisions

|  |  |  |
| --- | --- | --- |
| **Risk / assumption** | **Impact** | **Mitigation / decision** |
| **Cold-start problem: no Zones or activities nearby** | Users see an empty app and leave | Start in one campus/city; seed 3–5 active Zones, leaders and weekly schedule before public launch. |
| **Feature sprawl** | Solo developer cannot ship or maintain all modules | Release gates; single-player quest games first; defer live multiplayer, video, DMs, AI, payments and advanced matching. |
| **Location misuse or stalking** | Physical safety and privacy harm | Approximate location, opt-in people visibility, no live tracking, block/report and venue access rules. |
| **Abusive or unsafe quests** | Users may be encouraged into dangerous activity | Quest safety rules, pre-publication review, report flow and prohibited activity taxonomy. |
| **Vote manipulation / popularity bias** | Unfair results and loss of trust | Eligibility snapshot, no self-vote, unique DB constraints, hidden totals option, deterministic tie-breaks and judge review. |
| **Free-tier limits or provider changes** | Unexpected outage or cost | Provider adapters, quota alerts, feature flags, budget ceilings and upgrade plan. |
| **WebRTC complexity/cost** | High solo-dev operations burden | Managed SFU; live media out of the pilot; concurrency caps. |
| **Copyright and unsafe uploads** | Legal and security exposure | Allowed types, upload validation, user reporting, takedown process and source licensing. |
| **Weak differentiation** | Users choose established products | Validate the complete learn→collaborate→do→prove journey; don't compete as a generic chat or event app. |
| **Privacy-law change or non-compliance** | Regulatory and trust risk | Legal review against current India DPDP commencement timeline and other applicable laws. |

## 19.1 Decisions fixed in this SRS

* Responsive web application is the primary platform.
* Hybrid local and global Zones.
* Privacy-first location discovery; no live user tracking.
* Zones are persistent; quests and activities are time-bound.
* Community-created problems can become leader-approved quests.
* Individual and team participation are supported.
* Digital XP/badges are the default rewards; no automated cash payouts in MVP.
* Single-player quest games are in the pilot; focus rooms are dropped and live audio/video is deferred to a later release.
* WebRTC is managed by a provider if/when introduced; no custom SFU.
* Core platform is free to create and join during the pilot; monetization is optional and non-pay-to-win.

## 19.2 Items to verify before implementation/launch

* Confirm PostGIS availability and supported extension/version on the selected Neon plan; otherwise implement coarse indexed coordinates first.
* Confirm Vercel plan terms, Fluid compute/WebSocket availability, function duration and cost at the time of deployment.
* Confirm current Cloudinary, LiveKit, Resend and realtime-provider quotas/prices.
* Choose map tile and geocoding providers suitable for the expected usage and terms.
* Confirm exact India DPDP Act/Rules commencement dates and legal obligations at launch.
* Choose whether direct messaging is required; default is defer until safety/moderation is ready.
* Decide the initial pilot city/campus and recruit actual Zone leaders before opening signups.

# 20. Glossary

|  |  |
| --- | --- |
| **Term** | **Definition** |
| **Zonbify** | The overall platform. |
| **Zone** | A persistent community around a place, interest, skill or problem. |
| **Zone Radar** | Map/list discovery for Zones, people (opt-in), activities and quests. |
| **Problem** | A member-submitted issue, opportunity or idea that may become one or more quests. |
| **Quest** | A structured challenge or mission with rules, deadlines, eligibility and outcomes. |
| **Quest chain / Impact Chain** | A sequence of dependent quests that move from discovery to solution and documented impact. |
| **Activity** | A scheduled online, offline or hybrid event/meetup. |
| **Team** | A group of members collaborating on a quest or project. |
| **Submission** | A participant's evidence or deliverable for a specific quest. |
| **Quest game** | A small admin-added single-player casual game (for example 2048, tic-tac-toe or a puzzle) played inside a community event. |
| **Game event** | A time-bound event created by a community admin around a quest game, with eligibility, attempt limits and verified-score standings. |
| **Skill Path** | A structured learning journey with resources, practice and demonstrated outcomes. |
| **XP** | Non-cash progression points recorded in an auditable ledger. |
| **Badge** | An achievement with explicit criteria and evidence. |
| **Portfolio** | A member's curated record of demonstrated projects and contributions. |

# 21. References and provider documentation

The following sources were consulted for provider capabilities, policy and competitive context. Provider quotas and terms change; verify them immediately before implementation and launch.

* Next.js environment variables: https://nextjs.org/docs/app/guides/environment-variables
* Next.js production checklist: https://nextjs.org/docs/app/guides/production-checklist
* Vercel WebSockets documentation: https://vercel.com/docs/functions/websockets
* Vercel WebSockets generally available announcement (20 Oct 2026): https://vercel.com/changelog/websocket-support-is-now-generally-available
* Neon plans and current free-tier limits: https://neon.com/docs/introduction/plans
* Cloudinary pricing: https://cloudinary.com/pricing
* LiveKit pricing: https://livekit.com/pricing
* Resend pricing: https://resend.com/pricing
* OpenStreetMap tile usage policy: https://operations.osmfoundation.org/policies/tiles/
* Nominatim usage policy: https://operations.osmfoundation.org/policies/nominatim/
* PostGIS ST\_DWithin spatial query reference: https://postgis.net/docs/ST\_DWithin.html
* Google OAuth 2.0 web server flow: https://developers.google.com/identity/protocols/oauth2/web-server
* India MeitY DPDP Rules 2025: https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa
* India PIB DPDP Rules announcement: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190014&lang=2&reg=3
* OWASP Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authentication\_Cheat\_Sheet.html
* OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File\_Upload\_Cheat\_Sheet.html
* Meetup product overview: https://www.meetup.com/about/
* Discord community server guide: https://support.discord.com/hc/en-us/articles/33023827550359-Discord-Server-Setup-Guide
* Strava group challenges: https://support.strava.com/en-us/articles/15401736-how-do-group-challenges-work-on-strava

This SRS is a product and engineering baseline, not a legal opinion, security certification, provider SLA or guarantee of zero operating cost. Production readiness requires implementation, testing, operational ownership and review against the actual services and laws in force.

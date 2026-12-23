# Data and API (summary of SRS §9–10)

## Tables by phase
1. users, accounts, sessions, verification_token, skills, user_skills, user_interests, user_privacy_settings, rate_limits, audit_logs, job_outbox
2. zones, zone_members, zone_invites, zone_rules, zone_locations, user_location_preferences, activities, activity_rsvps, activity_attendance, reports, blocks, mutes
3. problems (+comments, supports, status_history), quests, quest_instances, quest_participants, teams (+members, invitations, tasks), quest_submissions, submission_assets, submission_reviews, votes, vote_eligibility_snapshots, quest_results, result_adjustments, xp_transactions, badges, badge_awards, portfolio_items
4. moderation_cases, moderation_actions, appeals, zone_posts, comments, notifications, notification_preferences, games, game_events, game_sessions, game_scores, feature_flags, webhook_events

Zone roles live on `zone_members.role` unless a user needs several at once.

## Key constraints
unique: username; (zone,user); (activity,user); (instance,voter) vote; instance result; (game_event,user) best score; XP idempotency_key; provider event id.
check: capacity ≥ 0; start < end; submission deadline ≤ review end ≤ voting end.
lock rows for: capacity joins, voting, finalization, XP.

## API
Base `/api/v1`. Endpoint list: SRS §10.
```
success: { "data": ..., "nextCursor": null }
error:   { "error": { "code": "ZONE_FULL", "message": "...", "requestId": "..." } }
```
401 signed out · 403 not allowed · 404 missing or invisible · 409 conflict · 422 invalid · 429 limited.
Idempotency keys for votes, finalization, game score submissions, webhooks.

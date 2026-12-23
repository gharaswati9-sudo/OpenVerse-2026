-- Migration 5: Phase 3 quest loop indexes

BEGIN;

CREATE INDEX IF NOT EXISTS idx_problems_zone_status ON problems(zone_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_problem_comments_problem ON problem_comments(problem_id, created_at);
CREATE INDEX IF NOT EXISTS idx_problem_status_history_problem ON problem_status_history(problem_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quest_instances_zone_status ON quest_instances(zone_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quest_instances_deadlines ON quest_instances(submission_deadline, voting_deadline);
CREATE INDEX IF NOT EXISTS idx_quest_participants_user ON quest_participants(user_id, status);
CREATE INDEX IF NOT EXISTS idx_teams_quest ON teams(quest_instance_id);
CREATE INDEX IF NOT EXISTS idx_team_members_user ON team_members(user_id);

CREATE INDEX IF NOT EXISTS idx_quest_submissions_quest_status ON quest_submissions(quest_instance_id, status);
CREATE INDEX IF NOT EXISTS idx_submission_reviews_submission ON submission_reviews(submission_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_votes_quest ON votes(quest_instance_id);
CREATE INDEX IF NOT EXISTS idx_xp_transactions_user ON xp_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_badge_awards_user ON badge_awards(user_id, awarded_at DESC);
CREATE INDEX IF NOT EXISTS idx_portfolio_items_user ON portfolio_items(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_problems_created ON problems(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_quest_instances_created ON quest_instances(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_quest_notices_quest ON quest_notices(quest_instance_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_team_invitations_invitee ON team_invitations(invitee_id, status);
CREATE INDEX IF NOT EXISTS idx_quest_amendments_quest ON quest_amendments(quest_instance_id, version DESC);

COMMIT;

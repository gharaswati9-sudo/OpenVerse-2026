-- Zonbify indexes: Problem and quest indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS idx_problems_zone_status ON problems(zone_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_problem_comments_problem ON problem_comments(problem_id, created_at);

CREATE INDEX IF NOT EXISTS idx_problem_status_history_problem ON problem_status_history(problem_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quest_instances_zone_status ON quest_instances(zone_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quest_instances_deadlines ON quest_instances(submission_deadline, voting_deadline);

CREATE INDEX IF NOT EXISTS idx_quest_participants_user ON quest_participants(user_id, status);

CREATE INDEX IF NOT EXISTS idx_problems_created ON problems(created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_quest_instances_created ON quest_instances(created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_quest_notices_quest ON quest_notices(quest_instance_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quest_comments_quest ON quest_comments(quest_instance_id, created_at);

COMMIT;

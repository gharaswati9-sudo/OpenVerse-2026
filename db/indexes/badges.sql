-- Zonbify indexes: XP, badge, portfolio and leaderboard indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS idx_xp_transactions_user ON xp_transactions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_badge_awards_user ON badge_awards(user_id, awarded_at DESC);

CREATE INDEX IF NOT EXISTS idx_portfolio_items_user ON portfolio_items(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS xp_transactions_source_idx
  ON xp_transactions (source_id, user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS badge_awards_user_source_idx
  ON badge_awards (user_id, source_id, awarded_at DESC);

CREATE INDEX IF NOT EXISTS portfolio_items_user_quest_idx
  ON portfolio_items (user_id, quest_instance_id, submission_id);

COMMIT;

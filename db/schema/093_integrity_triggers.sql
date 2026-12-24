-- Zonbify schema: cross-table integrity triggers.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

DROP TRIGGER IF EXISTS quest_submissions_team_quest_check ON quest_submissions;
CREATE TRIGGER quest_submissions_team_quest_check
BEFORE INSERT OR UPDATE OF team_id, quest_instance_id ON quest_submissions
FOR EACH ROW EXECUTE FUNCTION assert_submission_team_quest();

DROP TRIGGER IF EXISTS votes_submission_quest_check ON votes;
CREATE TRIGGER votes_submission_quest_check
BEFORE INSERT OR UPDATE OF submission_id, quest_instance_id ON votes
FOR EACH ROW EXECUTE FUNCTION assert_vote_submission_quest();

DROP TRIGGER IF EXISTS game_sessions_event_game_check ON game_sessions;
CREATE TRIGGER game_sessions_event_game_check
BEFORE INSERT OR UPDATE OF game_event_id, game_id ON game_sessions
FOR EACH ROW EXECUTE FUNCTION assert_game_event_game();

DROP TRIGGER IF EXISTS game_scores_event_game_check ON game_scores;
CREATE TRIGGER game_scores_event_game_check
BEFORE INSERT OR UPDATE OF game_event_id, game_id ON game_scores
FOR EACH ROW EXECUTE FUNCTION assert_game_event_game();

DROP TRIGGER IF EXISTS game_scores_best_session_check ON game_scores;
CREATE TRIGGER game_scores_best_session_check
BEFORE INSERT OR UPDATE OF best_session_id, game_event_id, user_id, game_id ON game_scores
FOR EACH ROW EXECUTE FUNCTION assert_best_session_match();

COMMIT;

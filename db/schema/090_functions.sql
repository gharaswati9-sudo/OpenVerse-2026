-- Zonbify schema: shared trigger functions.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION forbid_history_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit and moderation history is append-only';
END;
$$;

CREATE OR REPLACE FUNCTION assert_submission_team_quest()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.team_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM teams t
    WHERE t.id = NEW.team_id AND t.quest_instance_id = NEW.quest_instance_id
  ) THEN
    RAISE EXCEPTION 'quest submission team must belong to the same quest'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION assert_vote_submission_quest()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM quest_submissions s
    WHERE s.id = NEW.submission_id AND s.quest_instance_id = NEW.quest_instance_id
  ) THEN
    RAISE EXCEPTION 'vote submission must belong to the same quest'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION assert_game_event_game()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM game_events ge
    WHERE ge.id = NEW.game_event_id AND ge.game_id = NEW.game_id
  ) THEN
    RAISE EXCEPTION 'game event and game must match'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION assert_best_session_match()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.best_session_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM game_sessions s
    WHERE s.id = NEW.best_session_id
      AND s.game_event_id = NEW.game_event_id
      AND s.user_id = NEW.user_id
      AND s.game_id = NEW.game_id
  ) THEN
    RAISE EXCEPTION 'best session must match the score event and user'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;

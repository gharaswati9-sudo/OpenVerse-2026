-- Zonbify schema: updated-at triggers.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

DROP TRIGGER IF EXISTS users_set_updated_at ON users;
CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS user_skills_set_updated_at ON user_skills;
CREATE TRIGGER user_skills_set_updated_at
BEFORE UPDATE ON user_skills
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS job_outbox_set_updated_at ON job_outbox;
CREATE TRIGGER job_outbox_set_updated_at
BEFORE UPDATE ON job_outbox
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zones_set_updated_at ON zones;
CREATE TRIGGER zones_set_updated_at BEFORE UPDATE ON zones
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_rules_set_updated_at ON zone_rules;
CREATE TRIGGER zone_rules_set_updated_at BEFORE UPDATE ON zone_rules
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_members_set_updated_at ON zone_members;
CREATE TRIGGER zone_members_set_updated_at BEFORE UPDATE ON zone_members
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_join_requests_set_updated_at ON zone_join_requests;
CREATE TRIGGER zone_join_requests_set_updated_at BEFORE UPDATE ON zone_join_requests
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_locations_set_updated_at ON zone_locations;
CREATE TRIGGER zone_locations_set_updated_at BEFORE UPDATE ON zone_locations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS activities_set_updated_at ON activities;
CREATE TRIGGER activities_set_updated_at BEFORE UPDATE ON activities
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS activity_locations_set_updated_at ON activity_locations;
CREATE TRIGGER activity_locations_set_updated_at BEFORE UPDATE ON activity_locations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS activity_rsvps_set_updated_at ON activity_rsvps;
CREATE TRIGGER activity_rsvps_set_updated_at BEFORE UPDATE ON activity_rsvps
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS user_location_preferences_set_updated_at ON user_location_preferences;
CREATE TRIGGER user_location_preferences_set_updated_at BEFORE UPDATE ON user_location_preferences
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS moderation_cases_set_updated_at ON moderation_cases;
CREATE TRIGGER moderation_cases_set_updated_at BEFORE UPDATE ON moderation_cases
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS appeals_set_updated_at ON appeals;
CREATE TRIGGER appeals_set_updated_at BEFORE UPDATE ON appeals
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS platform_categories_set_updated_at ON platform_categories;
CREATE TRIGGER platform_categories_set_updated_at BEFORE UPDATE ON platform_categories
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS platform_quest_templates_set_updated_at ON platform_quest_templates;
CREATE TRIGGER platform_quest_templates_set_updated_at BEFORE UPDATE ON platform_quest_templates
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS feature_flags_set_updated_at ON feature_flags;
CREATE TRIGGER feature_flags_set_updated_at BEFORE UPDATE ON feature_flags
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS announcements_set_updated_at ON announcements;
CREATE TRIGGER announcements_set_updated_at BEFORE UPDATE ON announcements
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS zone_posts_set_updated_at ON zone_posts;
CREATE TRIGGER zone_posts_set_updated_at BEFORE UPDATE ON zone_posts
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS comments_set_updated_at ON comments;
CREATE TRIGGER comments_set_updated_at BEFORE UPDATE ON comments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS notification_preferences_set_updated_at ON notification_preferences;
CREATE TRIGGER notification_preferences_set_updated_at BEFORE UPDATE ON notification_preferences
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS games_set_updated_at ON games;
CREATE TRIGGER games_set_updated_at BEFORE UPDATE ON games
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS game_events_set_updated_at ON game_events;
CREATE TRIGGER game_events_set_updated_at BEFORE UPDATE ON game_events
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS game_sessions_set_updated_at ON game_sessions;
CREATE TRIGGER game_sessions_set_updated_at BEFORE UPDATE ON game_sessions
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS game_scores_set_updated_at ON game_scores;
CREATE TRIGGER game_scores_set_updated_at BEFORE UPDATE ON game_scores
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS data_requests_set_updated_at ON data_requests;
CREATE TRIGGER data_requests_set_updated_at BEFORE UPDATE ON data_requests
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;

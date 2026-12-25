-- =============================================================================
-- Zonbify — PostgreSQL Unseed Script (unseed_data.sql)
-- Reverses all inserts performed by seed_data_2.sql
-- Safe to re-run; wrapped in a transaction.
-- Deletes in reverse foreign-key dependency order.
-- =============================================================================

BEGIN;

-- 1. Teams & Team Members (dependent on teams, users, quests/zones)
DELETE FROM team_members;
DELETE FROM teams;

-- 2. Quests & Quest Participants
DELETE FROM quest_participants;
DELETE FROM quest_instances;

-- 3. Problems, Comments & Supports
DELETE FROM problem_supports;
DELETE FROM problem_comments;
DELETE FROM problems;

-- 4. Activities & RSVPs
DELETE FROM activity_rsvps;
DELETE FROM activities;

-- 5. User Skills
DELETE FROM user_skills;

-- 6. Zones, Zone Rules & Zone Members
DELETE FROM zone_members;
DELETE FROM zone_rules;
DELETE FROM zones;

-- 7. Reference & Configuration Tables
DELETE FROM badges;
DELETE FROM feature_flags;
DELETE FROM games;
DELETE FROM skills;

-- 8. Users (root entity)
DELETE FROM users;

COMMIT;

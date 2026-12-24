-- Zonbify indexes: Platform configuration indexes.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

CREATE INDEX IF NOT EXISTS platform_categories_kind_sort_idx
  ON platform_categories (kind, sort_order, label);

CREATE INDEX IF NOT EXISTS badge_definitions_key_version_idx
  ON badge_definitions (key, version DESC);

CREATE INDEX IF NOT EXISTS platform_quest_templates_active_idx
  ON platform_quest_templates (active, title);

CREATE INDEX IF NOT EXISTS announcements_active_window_idx
  ON announcements (active, starts_at, ends_at);

COMMIT;

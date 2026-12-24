-- Zonbify seed: shared skill reference data.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

INSERT INTO skills (name, slug) VALUES
  ('Web development', 'web-development'),
  ('JavaScript', 'javascript'),
  ('TypeScript', 'typescript'),
  ('Python', 'python'),
  ('UI design', 'ui-design'),
  ('Graphic design', 'graphic-design'),
  ('Public speaking', 'public-speaking'),
  ('Project management', 'project-management'),
  ('Community organizing', 'community-organizing'),
  ('Photography', 'photography'),
  ('Video editing', 'video-editing'),
  ('Data analysis', 'data-analysis'),
  ('Writing', 'writing'),
  ('Marketing', 'marketing'),
  ('Event planning', 'event-planning'),
  ('Sustainability', 'sustainability'),
  ('Electronics', 'electronics'),
  ('3D printing', '3d-printing'),
  ('Fundraising', 'fundraising'),
  ('Facilitation', 'facilitation')
ON CONFLICT (name) DO NOTHING;

COMMIT;

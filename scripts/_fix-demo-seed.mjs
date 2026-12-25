import { readFileSync, writeFileSync } from "node:fs";

const path = "db/seeds/seed_data.sql";
const lines = readFileSync(path, "utf8").split(/\r?\n/);

const mapUuid = (re, keyIndex, slugify = false) => {
  const map = new Map();
  for (const line of lines) {
    if (!re.test(line)) continue;
    const values = line.slice(line.indexOf(" VALUES ") + 8);
    const m = values.match(/^\('([0-9a-f-]{36})', '([^']+)'/);
    if (m) map.set(m[1], slugify ? m[2] : m[2]);
  }
  return map;
};

const skillMap = new Map();
for (const line of lines) {
  if (!line.startsWith("INSERT INTO skills ")) continue;
  const m = line.match(/VALUES \('([0-9a-f-]{36})', '([^']+)', '([^']+)'/);
  if (m) skillMap.set(m[1], m[2]);
}
const gameMap = new Map();
for (const line of lines) {
  if (!line.startsWith("INSERT INTO games ")) continue;
  const m = line.match(/VALUES \('([0-9a-f-]{36})', '([^']+)'/);
  if (m) gameMap.set(m[1], m[2]);
}
const badgeMap = new Map();
for (const line of lines) {
  if (!line.startsWith("INSERT INTO badges ")) continue;
  const m = line.match(/VALUES \('([0-9a-f-]{36})', '([^']+)'/);
  if (m) badgeMap.set(m[1], m[2]);
}

const out = [];
let skipping = false;
for (const line of lines) {
  if (/^INSERT INTO (skills|games|badges|feature_flags) /.test(line)) continue;

  let next = line;
  if (next.startsWith("INSERT INTO user_skills ")) {
    for (const [id, name] of skillMap) {
      next = next.replace(
        `'${id}'`,
        `(SELECT id FROM skills WHERE name = '${name.replace(/'/g, "''")}')`,
      );
    }
  }
  if (next.startsWith("INSERT INTO badge_awards ")) {
    for (const [id, key] of badgeMap) {
      next = next.replace(
        `'${id}'`,
        `(SELECT id FROM badges WHERE key = '${key.replace(/'/g, "''")}')`,
      );
    }
  }
  if (next.startsWith("INSERT INTO game_events ")) {
    for (const [id, slug] of gameMap) {
      next = next.replace(
        `'${id}'`,
        `(SELECT id FROM games WHERE slug = '${slug.replace(/'/g, "''")}')`,
      );
    }
  }
  if (
    next.startsWith("INSERT INTO game_sessions ") ||
    next.startsWith("INSERT INTO game_scores ")
  ) {
    for (const [id, slug] of gameMap) {
      next = next.replaceAll(
        `'${id}'`,
        `(SELECT id FROM games WHERE slug = '${slug.replace(/'/g, "''")}')`,
      );
    }
  }
  out.push(next);
}

const header = `-- =====================================================================
-- Zonbify DEMO seed data (demo/staging only, never production)
-- Adds 30 demo users, 8 demo Zones, activities, quests, problems, game events.
-- Uses the existing reference skills/games/badges/flags; do not re-insert them.
-- Safe to re-run: wrapped in BEGIN/COMMIT with ON CONFLICT DO NOTHING.
-- Run db/seeds/unseed_data.sql to remove the demo rows.
-- =====================================================================`;

let body = out.join("\n");
body = body.replace(/^-- =+\r?\n-- Zonbify PostgreSQL Seed Data.*\r?\n-- =+\r?\n/, header + "\n");
// Mark demo users and zones clearly.
body = body.replace(/INSERT INTO users \((.*?)\) VALUES \(/g, "INSERT INTO users ($1) VALUES (");
writeFileSync(path, body);
console.log("skills", skillMap.size, "games", gameMap.size, "badges", badgeMap.size);

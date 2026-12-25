import pg from "pg";

const url = process.env.NEON_DATABASE_URL;
if (!url) throw new Error("NEON_DATABASE_URL missing");
const parsed = new URL(url);
console.log(
  "host:",
  parsed.hostname,
  "port:",
  parsed.port || "5432",
  "sslmode:",
  parsed.searchParams.get("sslmode"),
);

const pool = new pg.Pool({ connectionString: url, max: 2 });
const t = async (label, sql) => {
  const start = performance.now();
  const result = await pool.query(sql);
  console.log(label, Math.round(performance.now() - start), "ms", "rows:", result.rowCount);
};
await t("connect+select1", "SELECT 1");
for (let i = 0; i < 5; i++) await t("select1", "SELECT 1");
await t(
  "counts",
  "SELECT (SELECT count(*) FROM users) users, (SELECT count(*) FROM zone_posts) posts, (SELECT count(*) FROM zones) zones",
);
await pool.end();

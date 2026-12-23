const UPGRADABLE_SSL_MODES = new Set(["prefer", "require", "verify-ca"]);

/**
 * Normalizes Postgres connection strings so pg v8 / pg-connection-string
 * does not emit the libpq SSL alias deprecation warning when Neon URLs pass
 * `?sslmode=require` (which already behaves as `verify-full` in pg v8).
 */
export function normalizePgConnectionString(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();
    const libpqCompat = parsed.searchParams.get("uselibpqcompat")?.toLowerCase() === "true";
    if (!libpqCompat && sslMode && UPGRADABLE_SSL_MODES.has(sslMode)) {
      parsed.searchParams.set("sslmode", "verify-full");
      return parsed.toString();
    }
    return connectionString;
  } catch {
    return connectionString;
  }
}

import "server-only";
import pg from "pg";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import { env } from "@/lib/env";
import { logEvent } from "@/lib/observability";
import { normalizePgConnectionString } from "@/lib/db/connection";

const { Pool } = pg;

const globalForDb = globalThis as unknown as { zonbifyPool?: pg.Pool };

export function getPool(): pg.Pool {
  if (!globalForDb.zonbifyPool) {
    const pool = new Pool({
      connectionString: normalizePgConnectionString(env.NEON_DATABASE_URL),
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 15_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 5_000,
    });
    pool.on("error", (error) => {
      const code = (error as NodeJS.ErrnoException).code ?? error.name;
      logEvent("error", "db.idle_client_error", { code });
    });
    globalForDb.zonbifyPool = pool;
  }
  return globalForDb.zonbifyPool;
}

export async function pingDatabase(timeoutMs = 3000): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      query("SELECT 1"),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("db_ping_timeout")), timeoutMs);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

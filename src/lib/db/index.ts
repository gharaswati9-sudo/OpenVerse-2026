import "server-only";
import net from "node:net";
import pg from "pg";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import { env } from "@/lib/env";
import { logEvent } from "@/lib/observability";
import { normalizePgConnectionString } from "@/lib/db/connection";

const { Pool } = pg;

// Every new pg connection pays TCP + TLS + SCRAM round-trips against the
// remote pooler. Node's happy-eyeballs autoSelectFamily races multiple
// addresses with a 250ms attempt timeout, which is shorter than a typical
// cross-region RTT, so it retries addresses and delays connect by ~0.5-1s.
if (typeof net.setDefaultAutoSelectFamily === "function") {
  net.setDefaultAutoSelectFamily(false);
}

const globalForDb = globalThis as unknown as {
  zonbifyPool?: pg.Pool;
  zonbifyPoolWarmed?: boolean;
};

const POOL_MAX = 12;
const WARM_CONNECTIONS = 8;

function warmPool(pool: pg.Pool) {
  for (let index = 0; index < WARM_CONNECTIONS; index += 1) {
    void pool
      .connect()
      .then((client) => client.release())
      .catch(() => undefined);
  }
}

export function getPool(): pg.Pool {
  if (!globalForDb.zonbifyPool) {
    const pool = new Pool({
      connectionString: normalizePgConnectionString(env.NEON_DATABASE_URL),
      max: POOL_MAX,
      min: WARM_CONNECTIONS,
      idleTimeoutMillis: 0,
      connectionTimeoutMillis: 15_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 1_000,
    });
    pool.on("error", (error) => {
      const code = (error as NodeJS.ErrnoException).code ?? error.name;
      logEvent("info", "db.pool_idle_client_error", { code });
    });
    globalForDb.zonbifyPool = pool;
  } else {
    const options = globalForDb.zonbifyPool.options as {
      max?: number;
      min?: number;
      idleTimeoutMillis?: number | null;
    };
    options.max = POOL_MAX;
    options.min = WARM_CONNECTIONS;
    options.idleTimeoutMillis = 0;
  }
  if (process.env.NODE_ENV === "development" && !globalForDb.zonbifyPoolWarmed) {
    globalForDb.zonbifyPoolWarmed = true;
    warmPool(globalForDb.zonbifyPool);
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

import "server-only";
import pg from "pg";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import { env } from "@/lib/env";

const { Pool } = pg;

const globalForDb = globalThis as unknown as { zonbifyPool?: pg.Pool };

export function getPool(): pg.Pool {
  if (!globalForDb.zonbifyPool) {
    globalForDb.zonbifyPool = new Pool({
      connectionString: env.NEON_DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return globalForDb.zonbifyPool;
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

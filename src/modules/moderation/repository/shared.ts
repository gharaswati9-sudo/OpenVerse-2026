import "server-only";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import { query } from "@/lib/db";

export type Runner = PoolClient | null | undefined;

export async function run<T extends QueryResultRow>(
  client: Runner,
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<T>> {
  if (client) return client.query<T>(text, params);
  return query<T>(text, params);
}

export function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function toRequiredIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function escapeLike(value: string): string {
  return value.replace(/[!%_]/g, (match) => `!${match}`);
}

export function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

import type { PoolClient } from "pg";

export interface AuditEntry {
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

/** Appends a privileged-action row. Call inside the same transaction as the change. */
export async function writeAudit(client: PoolClient, entry: AuditEntry): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [
      entry.actorUserId,
      entry.action,
      entry.entityType,
      entry.entityId ?? null,
      JSON.stringify(entry.metadata ?? {}),
    ],
  );
}

/** Queues a side effect (notifications/email later) without doing it inside the transaction. */
export async function enqueueOutbox(
  client: PoolClient,
  type: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await client.query(`INSERT INTO job_outbox (type, payload) VALUES ($1, $2::jsonb)`, [
    type,
    JSON.stringify(payload),
  ]);
}

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  const record = error as { code?: string; constraint?: string };
  if (record.code !== "23505") return false;
  return constraint ? record.constraint === constraint : true;
}

export function isCheckViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    ((error as { code?: string }).code === "23514" || (error as { code?: string }).code === "23503")
  );
}

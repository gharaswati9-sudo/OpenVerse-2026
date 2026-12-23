import "server-only";
import { query } from "@/lib/db";

export interface AccountStanding {
  exists: boolean;
  suspendedUntil: Date | null;
  deletedAt: Date | null;
  anonymizedAt: Date | null;
  discoveryRestrictedUntil: Date | null;
}

export async function getAccountStanding(userId: string): Promise<AccountStanding> {
  const result = await query<{
    suspended_until: Date | string | null;
    deleted_at: Date | string | null;
    anonymized_at: Date | string | null;
    discovery_restricted_until: Date | string | null;
  }>(
    `SELECT suspended_until, deleted_at, anonymized_at, discovery_restricted_until
     FROM users WHERE id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) {
    return {
      exists: false,
      suspendedUntil: null,
      deletedAt: null,
      anonymizedAt: null,
      discoveryRestrictedUntil: null,
    };
  }
  const toDate = (value: Date | string | null) =>
    value ? (value instanceof Date ? value : new Date(value)) : null;
  return {
    exists: true,
    suspendedUntil: toDate(row.suspended_until),
    deletedAt: toDate(row.deleted_at),
    anonymizedAt: toDate(row.anonymized_at),
    discoveryRestrictedUntil: toDate(row.discovery_restricted_until),
  };
}

export function isActivelySuspended(standing: AccountStanding, now = new Date()): boolean {
  return Boolean(standing.suspendedUntil && standing.suspendedUntil.getTime() > now.getTime());
}

export function isDiscoveryRestricted(standing: AccountStanding, now = new Date()): boolean {
  return Boolean(
    standing.discoveryRestrictedUntil &&
    standing.discoveryRestrictedUntil.getTime() > now.getTime(),
  );
}

export function isAccountDeleted(standing: AccountStanding): boolean {
  return Boolean(standing.deletedAt || standing.anonymizedAt || !standing.exists);
}

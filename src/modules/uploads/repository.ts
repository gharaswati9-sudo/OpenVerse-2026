import "server-only";
import { query } from "@/lib/db";
import type { CompletedAssetInfo, UploadPurpose } from "@/lib/storage/policy";

export interface AssetRecord {
  id: string;
  ownerUserId: string;
  purpose: UploadPurpose;
  parentType: "zone" | null;
  parentId: string | null;
  provider: "cloudinary";
  providerPublicId: string;
  folder: string;
  format: string | null;
  bytes: number | null;
  width: number | null;
  height: number | null;
  status: "pending" | "completed" | "rejected" | "deleted";
  createdAt: string;
  completedAt: string | null;
}

interface AssetRow {
  id: string;
  owner_user_id: string;
  purpose: UploadPurpose;
  parent_type: "zone" | null;
  parent_id: string | null;
  provider: "cloudinary";
  provider_public_id: string;
  folder: string;
  format: string | null;
  bytes: number | null;
  width: number | null;
  height: number | null;
  status: "pending" | "completed" | "rejected" | "deleted";
  created_at: Date | string;
  completed_at: Date | string | null;
}

const ASSET_COLUMNS = `id, owner_user_id, purpose, parent_type, parent_id, provider, provider_public_id,
  folder, format, bytes, width, height, status, created_at, completed_at`;

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapAsset(row: AssetRow): AssetRecord {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    purpose: row.purpose,
    parentType: row.parent_type,
    parentId: row.parent_id,
    provider: row.provider,
    providerPublicId: row.provider_public_id,
    folder: row.folder,
    format: row.format,
    bytes: row.bytes,
    width: row.width,
    height: row.height,
    status: row.status,
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
    completedAt: toIso(row.completed_at),
  };
}

export async function expireStalePending(userId: string, ttlMinutes: number): Promise<void> {
  await query(
    `UPDATE uploaded_assets
     SET status = 'rejected'
     WHERE owner_user_id = $1 AND status = 'pending'
       AND created_at < now() - ($2::int * interval '1 minute')`,
    [userId, ttlMinutes],
  );
}

export async function countQuota(
  userId: string,
): Promise<{ pending: number; daily: number; total: number }> {
  const result = await query<{ pending: number; daily: number; total: number }>(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
       COUNT(*) FILTER (WHERE status IN ('pending', 'completed') AND created_at > now() - interval '24 hours')::int AS daily,
       COUNT(*) FILTER (WHERE status IN ('pending', 'completed'))::int AS total
     FROM uploaded_assets
     WHERE owner_user_id = $1 AND purpose = 'zone_cover'`,
    [userId],
  );
  const row = result.rows[0];
  return {
    pending: Number(row?.pending ?? 0),
    daily: Number(row?.daily ?? 0),
    total: Number(row?.total ?? 0),
  };
}

export async function insertPendingAsset(input: {
  id: string;
  ownerUserId: string;
  purpose: UploadPurpose;
  parentId: string | null;
  providerPublicId: string;
  folder: string;
}): Promise<AssetRecord> {
  const result = await query<AssetRow>(
    `INSERT INTO uploaded_assets
       (id, owner_user_id, purpose, parent_type, parent_id, provider, provider_public_id, folder, status)
     VALUES ($1, $2, $3, $4, $5, 'cloudinary', $6, $7, 'pending')
     RETURNING ${ASSET_COLUMNS}`,
    [
      input.id,
      input.ownerUserId,
      input.purpose,
      input.parentId ? "zone" : null,
      input.parentId,
      input.providerPublicId,
      input.folder,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Asset insert returned no row");
  return mapAsset(row);
}

export async function findAssetForOwner(
  assetId: string,
  ownerUserId: string,
): Promise<AssetRecord | null> {
  const result = await query<AssetRow>(
    `SELECT ${ASSET_COLUMNS} FROM uploaded_assets WHERE id = $1 AND owner_user_id = $2`,
    [assetId, ownerUserId],
  );
  const row = result.rows[0];
  return row ? mapAsset(row) : null;
}

export async function markAssetRejected(assetId: string, ownerUserId: string): Promise<void> {
  await query(
    "UPDATE uploaded_assets SET status = 'rejected' WHERE id = $1 AND owner_user_id = $2 AND status = 'pending'",
    [assetId, ownerUserId],
  );
}

export async function completeAsset(
  assetId: string,
  ownerUserId: string,
  info: CompletedAssetInfo,
): Promise<AssetRecord> {
  const result = await query<AssetRow>(
    `UPDATE uploaded_assets
     SET status = 'completed', format = $3, bytes = $4, width = $5, height = $6, completed_at = now()
     WHERE id = $1 AND owner_user_id = $2 AND status = 'pending'
     RETURNING ${ASSET_COLUMNS}`,
    [assetId, ownerUserId, info.format.toLowerCase(), info.bytes, info.width, info.height],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Asset completion failed");
  return mapAsset(row);
}

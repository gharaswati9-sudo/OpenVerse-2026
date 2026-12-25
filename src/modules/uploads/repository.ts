import "server-only";
import { query } from "@/lib/db";
import type { CompletedAssetInfo, UploadParentType, UploadPurpose } from "@/lib/storage/policy";

export interface AssetRecord {
  id: string;
  ownerUserId: string;
  purpose: UploadPurpose;
  parentType: UploadParentType | null;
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
  parent_type: UploadParentType | null;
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
  purpose: UploadPurpose,
): Promise<{ pending: number; daily: number; total: number }> {
  const result = await query<{ pending: number; daily: number; total: number }>(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
       COUNT(*) FILTER (WHERE status IN ('pending', 'completed') AND created_at > now() - interval '24 hours')::int AS daily,
       COUNT(*) FILTER (WHERE status IN ('pending', 'completed'))::int AS total
     FROM uploaded_assets
     WHERE owner_user_id = $1 AND purpose = $2`,
    [userId, purpose],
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
  parentType: UploadParentType | null;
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
      input.parentId ? input.parentType : null,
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
  providerPublicId: string,
): Promise<AssetRecord> {
  const result = await query<AssetRow>(
    `UPDATE uploaded_assets
     SET status = 'completed', provider_public_id = $7, format = $3, bytes = $4,
         width = $5, height = $6, completed_at = now()
     WHERE id = $1 AND owner_user_id = $2 AND status = 'pending'
     RETURNING ${ASSET_COLUMNS}`,
    [
      assetId,
      ownerUserId,
      info.format.toLowerCase(),
      info.bytes,
      info.width,
      info.height,
      providerPublicId,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Asset completion failed");
  return mapAsset(row);
}

export interface ProblemUploadParent {
  id: string;
  zoneId: string;
  isMember: boolean;
}

export async function findProblemUploadParent(
  problemId: string,
  userId: string,
): Promise<ProblemUploadParent | null> {
  const result = await query<{ id: string; zone_id: string; is_member: boolean }>(
    `SELECT p.id, p.zone_id,
            EXISTS (SELECT 1 FROM zone_members zm WHERE zm.zone_id = p.zone_id AND zm.user_id = $2) AS is_member
     FROM problems p
     JOIN zones z ON z.id = p.zone_id
     WHERE p.id = $1 AND z.deleted_at IS NULL`,
    [problemId, userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { id: row.id, zoneId: row.zone_id, isMember: row.is_member === true };
}

export interface SubmissionUploadParent {
  id: string;
  authorId: string;
  submissionStatus: string;
  questStatus: string;
  submissionDeadline: Date | string;
  isMember: boolean;
}

export async function findSubmissionUploadParent(
  submissionId: string,
  userId: string,
): Promise<SubmissionUploadParent | null> {
  const result = await query<{
    id: string;
    author_id: string;
    submission_status: string;
    quest_status: string;
    submission_deadline: Date | string;
    is_member: boolean;
  }>(
    `SELECT s.id, s.author_id, s.status AS submission_status,
            q.status AS quest_status, q.submission_deadline,
            EXISTS (SELECT 1 FROM zone_members zm WHERE zm.zone_id = q.zone_id AND zm.user_id = $2) AS is_member
     FROM quest_submissions s
     JOIN quest_instances q ON q.id = s.quest_instance_id
     JOIN zones z ON z.id = q.zone_id
     WHERE s.id = $1 AND z.deleted_at IS NULL`,
    [submissionId, userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    authorId: row.author_id,
    submissionStatus: row.submission_status,
    questStatus: row.quest_status,
    submissionDeadline: row.submission_deadline,
    isMember: row.is_member === true,
  };
}

export async function countParentAssets(
  parentType: "problem" | "submission",
  parentId: string,
): Promise<number> {
  const table = parentType === "problem" ? "problem_assets" : "submission_assets";
  const column = parentType === "problem" ? "problem_id" : "submission_id";
  const result = await query<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM ${table} WHERE ${column} = $1`,
    [parentId],
  );
  return result.rows[0]?.count ?? 0;
}

export async function linkCompletedAsset(input: {
  purpose: "problem_attachment" | "submission_evidence";
  parentId: string;
  assetId: string;
}): Promise<void> {
  if (input.purpose === "problem_attachment") {
    await query(
      `INSERT INTO problem_assets (problem_id, uploaded_asset_id, position)
       SELECT $1, $2, COALESCE(MAX(position) + 1, 0) FROM problem_assets WHERE problem_id = $1
       ON CONFLICT (problem_id, uploaded_asset_id) DO NOTHING`,
      [input.parentId, input.assetId],
    );
    return;
  }
  await query(
    `INSERT INTO submission_assets (submission_id, uploaded_asset_id, position)
     SELECT $1, $2, COALESCE(MAX(position) + 1, 0) FROM submission_assets WHERE submission_id = $1
     ON CONFLICT (submission_id, uploaded_asset_id) DO NOTHING`,
    [input.parentId, input.assetId],
  );
}

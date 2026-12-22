import "server-only";
import { randomUUID } from "node:crypto";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { createCloudinaryProvider } from "@/lib/storage/cloudinary";
import { getStorageConfig } from "@/lib/storage";
import {
  PENDING_ASSET_TTL_MINUTES,
  folderForUpload,
  publicIdForAsset,
  quotaBlockReason,
  validateCompletedAsset,
  validateUploadIntent,
} from "@/lib/storage/policy";
import { buildSignedUpload } from "@/lib/storage/signature";
import { buildAssetDeliveryUrl } from "@/lib/storage/urls";
import * as repository from "@/modules/uploads/repository";
import type { AssetRecord } from "@/modules/uploads/repository";
import { completeUploadSchema, requestSignatureSchema } from "@/modules/uploads/schema";
import { canEditZone } from "@/modules/zones/policy";
import * as zonesRepository from "@/modules/zones/repository";

function invalidInput(error: {
  flatten: () => { fieldErrors: Record<string, string[]> };
}): AppError {
  return new AppError(
    "INVALID_INPUT",
    "Check the highlighted fields.",
    422,
    error.flatten().fieldErrors,
  );
}

async function enforceRateLimit(key: string, policy: { limit: number; windowSeconds: number }) {
  const result = await consumeRateLimit(key, policy.limit, policy.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

export interface SignedUploadView {
  assetId: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  publicId: string;
  uploadUrl: string;
  eager: string;
  allowedFormats: string;
  maxBytes: number;
}

export interface CompletedAssetView {
  assetId: string;
  purpose: string;
  status: "completed";
  url: string;
  width: number | null;
  height: number | null;
  bytes: number | null;
}

function toCompletedView(asset: AssetRecord, cloudName: string): CompletedAssetView {
  return {
    assetId: asset.id,
    purpose: asset.purpose,
    status: "completed",
    url: buildAssetDeliveryUrl(cloudName, asset.providerPublicId, 1200, 500),
    width: asset.width,
    height: asset.height,
    bytes: asset.bytes,
  };
}

async function assertCanUseParentZone(userId: string, parentId: string): Promise<void> {
  const zone = await zonesRepository.findZoneRowById(parentId);
  if (!zone || zone.deleted_at) throw new NotFoundError("Zone not found.");
  const membership = await zonesRepository.getMembership(zone.id, userId);
  const role = membership?.role ?? null;
  const isPublicOrUnlisted = zone.visibility !== "private";
  if (!isPublicOrUnlisted && !role) throw new NotFoundError("Zone not found.");
  if (!canEditZone(role)) {
    throw new AppError("FORBIDDEN", "You do not have permission to change this Zone's cover.", 403);
  }
  if (zone.archived_at) {
    throw new AppError("ZONE_ARCHIVED", "Restore the Zone before changing its cover.", 409);
  }
}

/**
 * Server verifies the user, optional parent Zone permission, upload intent and
 * quota before signing. Asset IDs, public IDs and folder paths are always
 * generated on the server and never accepted from the client.
 */
export async function requestUploadSignature(
  userId: string,
  rawInput: unknown,
): Promise<SignedUploadView> {
  const parsed = requestSignatureSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  const input = parsed.data;
  const validation = validateUploadIntent({
    purpose: input.purpose,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    width: input.width,
    height: input.height,
  });
  if (!validation.ok) {
    throw new AppError("INVALID_UPLOAD", validation.message, 422, { file: [validation.message] });
  }
  const config = getStorageConfig();
  if (!config) {
    throw new AppError("UPLOADS_UNAVAILABLE", "Image uploads are not configured yet.", 503);
  }
  await enforceRateLimit(`upload:sign:${userId}`, RATE_LIMIT_POLICIES.uploadSign);
  if (input.parentId) {
    await assertCanUseParentZone(userId, input.parentId);
  }

  await repository.expireStalePending(userId, PENDING_ASSET_TTL_MINUTES);
  const counts = await repository.countQuota(userId);
  const blocked = quotaBlockReason(counts);
  if (blocked) {
    throw new AppError("UPLOAD_QUOTA", blocked, 429);
  }

  const assetId = randomUUID();
  const folder = folderForUpload(input.purpose, input.parentId ?? null);
  const publicId = publicIdForAsset(assetId);
  await repository.insertPendingAsset({
    id: assetId,
    ownerUserId: userId,
    purpose: input.purpose,
    parentId: input.parentId ?? null,
    providerPublicId: publicId,
    folder,
  });

  const signed = buildSignedUpload({
    config,
    assetId,
    folder,
    maxBytes: validation.policy.maxBytes,
  });
  return {
    assetId: signed.assetId,
    cloudName: signed.cloudName,
    apiKey: signed.apiKey,
    timestamp: signed.timestamp,
    signature: signed.signature,
    folder: signed.folder,
    publicId: signed.publicId,
    uploadUrl: signed.uploadUrl,
    eager: signed.eager,
    allowedFormats: signed.allowedFormats,
    maxBytes: signed.maxBytes,
  };
}

/**
 * Verifies what the provider actually stored (format, bytes, dimensions) before
 * marking the asset complete. Invalid uploads are rejected and never attached.
 */
export async function completeUpload(
  userId: string,
  rawInput: unknown,
): Promise<CompletedAssetView> {
  const parsed = completeUploadSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`upload:complete:${userId}`, RATE_LIMIT_POLICIES.uploadComplete);
  const config = getStorageConfig();
  if (!config) {
    throw new AppError("UPLOADS_UNAVAILABLE", "Image uploads are not configured yet.", 503);
  }

  const asset = await repository.findAssetForOwner(parsed.data.assetId, userId);
  if (!asset) throw new NotFoundError("Upload not found.");
  if (asset.status === "completed") {
    return toCompletedView(asset, config.cloudName);
  }
  if (asset.status !== "pending") {
    throw new AppError(
      "UPLOAD_NOT_PENDING",
      "That upload can no longer be completed. Upload the image again.",
      409,
    );
  }
  const ageMs = Date.now() - new Date(asset.createdAt).getTime();
  if (ageMs > PENDING_ASSET_TTL_MINUTES * 60 * 1000) {
    await repository.markAssetRejected(asset.id, userId);
    throw new AppError("UPLOAD_EXPIRED", "That upload expired. Upload the image again.", 409);
  }
  if (asset.parentId) {
    await assertCanUseParentZone(userId, asset.parentId);
  }

  const provider = createCloudinaryProvider(config);
  const stored = await provider.fetchAsset(asset.providerPublicId);
  const check = validateCompletedAsset(asset.purpose, asset.providerPublicId, asset.folder, stored);
  if (!check.ok || !stored) {
    await repository.markAssetRejected(asset.id, userId);
    const message = check.ok ? "We could not verify that upload." : check.message;
    throw new AppError("UPLOAD_INVALID", message, 422, { file: [message] });
  }
  const completed = await repository.completeAsset(asset.id, userId, stored);
  return toCompletedView(completed, config.cloudName);
}

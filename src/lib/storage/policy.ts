// Pure upload policy: allowlists, limits and naming rules. No network or DB access.

export const ALLOWED_IMAGE_FORMATS = ["jpg", "jpeg", "png", "webp"] as const;
export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const EAGER_STRIP_TRANSFORMATION = "c_limit,w_1600,h_900,q_auto:good,fl_strip_profile";
export const ALLOWED_FORMATS_PARAM = "jpg,png,webp";
export const PENDING_ASSET_TTL_MINUTES = 120;

export interface UploadPolicy {
  allowedMimeTypes: readonly string[];
  allowedFormats: readonly string[];
  maxBytes: number;
  minBytes: number;
  minWidth: number;
  minHeight: number;
  maxWidth: number;
  maxHeight: number;
  maxPendingPerUser: number;
  maxDailyPerUser: number;
  maxTotalPerUser: number;
}

export const UPLOAD_PURPOSES = ["zone_cover", "problem_attachment", "submission_evidence"] as const;

export const MAX_ATTACHMENTS_PER_PARENT = 5;

export const UPLOAD_POLICIES = {
  zone_cover: {
    allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
    allowedFormats: ALLOWED_IMAGE_FORMATS,
    maxBytes: 5 * 1024 * 1024,
    minBytes: 512,
    minWidth: 400,
    minHeight: 225,
    maxWidth: 8000,
    maxHeight: 8000,
    maxPendingPerUser: 5,
    maxDailyPerUser: 15,
    maxTotalPerUser: 30,
  },
  problem_attachment: {
    allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
    allowedFormats: ALLOWED_IMAGE_FORMATS,
    maxBytes: 5 * 1024 * 1024,
    minBytes: 512,
    minWidth: 200,
    minHeight: 150,
    maxWidth: 8000,
    maxHeight: 8000,
    maxPendingPerUser: 5,
    maxDailyPerUser: 20,
    maxTotalPerUser: 60,
  },
  submission_evidence: {
    allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
    allowedFormats: ALLOWED_IMAGE_FORMATS,
    maxBytes: 8 * 1024 * 1024,
    minBytes: 512,
    minWidth: 200,
    minHeight: 150,
    maxWidth: 8000,
    maxHeight: 8000,
    maxPendingPerUser: 5,
    maxDailyPerUser: 25,
    maxTotalPerUser: 80,
  },
} as const satisfies Record<string, UploadPolicy>;

export type UploadPurpose = keyof typeof UPLOAD_POLICIES;

export type UploadParentType = "zone" | "problem" | "submission";

export function parentTypeForPurpose(purpose: UploadPurpose): UploadParentType {
  if (purpose === "zone_cover") return "zone";
  if (purpose === "problem_attachment") return "problem";
  return "submission";
}

export function purposeRequiresParent(purpose: UploadPurpose): boolean {
  return purpose !== "zone_cover";
}

export function isUploadPurpose(value: unknown): value is UploadPurpose {
  return typeof value === "string" && value in UPLOAD_POLICIES;
}

export interface UploadIntent {
  purpose: UploadPurpose;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
}

export type UploadValidation = { ok: true; policy: UploadPolicy } | { ok: false; message: string };

export function validateUploadIntent(intent: UploadIntent): UploadValidation {
  const policy: UploadPolicy | undefined = isUploadPurpose(intent.purpose)
    ? UPLOAD_POLICIES[intent.purpose]
    : undefined;
  if (!policy) return { ok: false, message: "Unsupported upload purpose." };
  const mime = intent.mimeType.trim().toLowerCase();
  if (!policy.allowedMimeTypes.includes(mime)) {
    return { ok: false, message: "Only JPG, PNG or WebP images are allowed." };
  }
  if (!Number.isFinite(intent.sizeBytes) || intent.sizeBytes < policy.minBytes) {
    return { ok: false, message: "That file is too small." };
  }
  if (intent.sizeBytes > policy.maxBytes) {
    return {
      ok: false,
      message: `Images must be ${Math.round(policy.maxBytes / (1024 * 1024))} MB or smaller.`,
    };
  }
  if (intent.width !== undefined || intent.height !== undefined) {
    const { width, height } = intent;
    if (
      width === undefined ||
      height === undefined ||
      !Number.isFinite(width) ||
      !Number.isFinite(height)
    ) {
      return { ok: false, message: "Provide both width and height." };
    }
    if (width < policy.minWidth || height < policy.minHeight) {
      return {
        ok: false,
        message: `Images must be at least ${policy.minWidth}×${policy.minHeight} pixels.`,
      };
    }
    if (width > policy.maxWidth || height > policy.maxHeight) {
      return {
        ok: false,
        message: `Images must be at most ${policy.maxWidth}×${policy.maxHeight} pixels.`,
      };
    }
  }
  return { ok: true, policy };
}

export interface CompletedAssetInfo {
  publicId: string;
  format: string;
  bytes: number;
  width: number;
  height: number;
}

export type CompletedAssetValidation = { ok: true } | { ok: false; message: string };

/** Server-side verification of what the provider actually stored. */
export function validateCompletedAsset(
  purpose: UploadPurpose,
  expectedPublicId: string,
  folder: string,
  asset: CompletedAssetInfo | null,
): CompletedAssetValidation {
  const policy: UploadPolicy = UPLOAD_POLICIES[purpose];
  if (!asset) return { ok: false, message: "We could not find that upload." };
  if (asset.publicId !== expectedPublicId) {
    return { ok: false, message: "Upload identifier does not match." };
  }
  if (!asset.publicId.startsWith(`${folder}/`)) {
    return { ok: false, message: "Upload folder does not match." };
  }
  const format = asset.format.trim().toLowerCase();
  if (!policy.allowedFormats.includes(format)) {
    return { ok: false, message: "Only JPG, PNG or WebP images are allowed." };
  }
  if (!Number.isFinite(asset.bytes) || asset.bytes <= 0 || asset.bytes > policy.maxBytes) {
    return { ok: false, message: "The uploaded file is larger than allowed." };
  }
  if (
    !Number.isFinite(asset.width) ||
    !Number.isFinite(asset.height) ||
    asset.width < policy.minWidth ||
    asset.height < policy.minHeight ||
    asset.width > policy.maxWidth ||
    asset.height > policy.maxHeight
  ) {
    return { ok: false, message: "The uploaded image dimensions are outside the allowed range." };
  }
  return { ok: true };
}

/** Opaque, server-chosen public ID. Never derived from client input. */
export function publicIdForAsset(assetId: string): string {
  return `zb_${assetId.replace(/-/g, "").toLowerCase()}`;
}

/** Server-chosen folder. Never trusts a client folder path. */
export function folderForUpload(purpose: UploadPurpose, parentId?: string | null): string {
  if (purpose === "zone_cover") {
    return parentId ? `zonbify/zones/${parentId}/covers` : "zonbify/zones/new/covers";
  }
  if (purpose === "problem_attachment") {
    if (!parentId) return "zonbify/problems/unlinked";
    return `zonbify/problems/${parentId}/attachments`;
  }
  if (!parentId) return "zonbify/submissions/unlinked";
  return `zonbify/submissions/${parentId}/evidence`;
}

export function quotaBlockReason(
  counts: {
    pending: number;
    daily: number;
    total: number;
  },
  purpose: UploadPurpose = "zone_cover",
): string | null {
  const policy: UploadPolicy = UPLOAD_POLICIES[purpose];
  if (counts.pending >= policy.maxPendingPerUser)
    return "Finish or wait for your pending uploads first.";
  if (counts.daily >= policy.maxDailyPerUser)
    return "Daily upload limit reached. Try again tomorrow.";
  if (counts.total >= policy.maxTotalPerUser)
    return "Upload storage quota reached for this account.";
  return null;
}

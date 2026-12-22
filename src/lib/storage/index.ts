import "server-only";
import { env } from "@/lib/env";
import type { CloudinarySignatureConfig } from "@/lib/storage/signature";

export type { CloudinarySignatureConfig };

/** Returns null when Cloudinary is not configured, so the app stays usable without uploads. */
export function getStorageConfig(): CloudinarySignatureConfig | null {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

export function getCloudName(): string | null {
  return env.CLOUDINARY_CLOUD_NAME ?? null;
}

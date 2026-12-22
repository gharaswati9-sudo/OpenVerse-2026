import "server-only";
import { v2 as cloudinary } from "cloudinary";
import type { CloudinarySignatureConfig } from "@/lib/storage/signature";
import type { CompletedAssetInfo } from "@/lib/storage/policy";

export interface StorageProvider {
  fetchAsset(publicId: string): Promise<CompletedAssetInfo | null>;
}

/**
 * Cloudinary Admin API adapter. Only used after a client uploads directly to
 * the signed upload URL, to verify what was actually stored.
 */
export function createCloudinaryProvider(config: CloudinarySignatureConfig): StorageProvider {
  return {
    async fetchAsset(publicId: string): Promise<CompletedAssetInfo | null> {
      cloudinary.config({
        cloud_name: config.cloudName,
        api_key: config.apiKey,
        api_secret: config.apiSecret,
        secure: true,
      });
      try {
        const resource = (await Promise.race([
          cloudinary.api.resource(publicId, { resource_type: "image" }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("cloudinary_timeout")), 8000),
          ),
        ])) as unknown as Record<string, unknown>;
        return {
          publicId: String(resource.public_id ?? ""),
          format: String(resource.format ?? "").toLowerCase(),
          bytes: Number(resource.bytes ?? 0),
          width: Number(resource.width ?? 0),
          height: Number(resource.height ?? 0),
        };
      } catch {
        return null;
      }
    },
  };
}

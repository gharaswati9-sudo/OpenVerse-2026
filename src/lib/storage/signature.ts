import { createHash } from "node:crypto";
import {
  ALLOWED_FORMATS_PARAM,
  EAGER_STRIP_TRANSFORMATION,
  publicIdForAsset,
} from "@/lib/storage/policy";

export interface CloudinarySignatureConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface SignedUpload {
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

const UNSIGNED_FIELDS = new Set(["file", "api_key", "cloud_name", "resource_type"]);

/**
 * Cloudinary signed-upload signature: sort parameters alphabetically (excluding
 * file, api_key, cloud_name and resource_type), join as k=v&..., append the API
 * secret and SHA-1 the result.
 */
export function signCloudinaryParams(params: Record<string, string>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .filter((key) => !UNSIGNED_FIELDS.has(key) && params[key] !== undefined && params[key] !== "")
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(`${toSign}${apiSecret}`).digest("hex");
}

export function buildSignedUpload(input: {
  config: CloudinarySignatureConfig;
  assetId: string;
  folder: string;
  maxBytes: number;
  timestamp?: number;
}): SignedUpload {
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);
  const publicId = publicIdForAsset(input.assetId);
  const params: Record<string, string> = {
    allowed_formats: ALLOWED_FORMATS_PARAM,
    eager: EAGER_STRIP_TRANSFORMATION,
    folder: input.folder,
    public_id: publicId,
    timestamp: String(timestamp),
  };
  const signature = signCloudinaryParams(params, input.config.apiSecret);
  return {
    assetId: input.assetId,
    cloudName: input.config.cloudName,
    apiKey: input.config.apiKey,
    timestamp,
    signature,
    folder: input.folder,
    publicId,
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(input.config.cloudName)}/image/upload`,
    eager: EAGER_STRIP_TRANSFORMATION,
    allowedFormats: ALLOWED_FORMATS_PARAM,
    maxBytes: input.maxBytes,
  };
}

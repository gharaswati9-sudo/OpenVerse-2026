export interface SignedUploadData {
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

export type ProviderUploadResult = { ok: true } | { ok: false; message: string };

function providerErrorMessage(body: string): string {
  if (!body) return "";
  try {
    const parsed = JSON.parse(body) as { error?: { message?: unknown } };
    const message = parsed.error?.message;
    return typeof message === "string" ? message : "";
  } catch {
    return body.trim();
  }
}

export function describeProviderRejection(status: number, body: string): string {
  const detail = providerErrorMessage(body).slice(0, 220);
  const lower = detail.toLowerCase();
  if (status === 401) {
    return "The image service rejected the upload because the Cloudinary API credentials are invalid. Check the CLOUDINARY_* values in your server environment.";
  }
  if (
    status === 403 &&
    (lower.includes("missing permissions") ||
      lower.includes("not allowed") ||
      lower.includes("forbidden") ||
      lower.includes("create"))
  ) {
    return "Image uploads are blocked by Cloudinary: this API key lacks upload/create permission. In Cloudinary Console, give the key a role with upload permission (or the Master Admin role), then try again.";
  }
  if (status === 413 || lower.includes("file size") || lower.includes("too large")) {
    return "The image service rejected that file as too large. Choose a smaller image and try again.";
  }
  if (lower.includes("invalid signature") || lower.includes("signature")) {
    return "The image service rejected the upload signature. The Cloudinary API secret in the server environment does not match the API key.";
  }
  return `The image service rejected that upload (HTTP ${status})${detail ? `: ${detail}` : ""}. Try another image, or check the Cloudinary upload settings if it keeps happening.`;
}

export async function uploadFileToProvider(
  signed: Pick<
    SignedUploadData,
    | "apiKey"
    | "timestamp"
    | "signature"
    | "folder"
    | "publicId"
    | "eager"
    | "allowedFormats"
    | "uploadUrl"
  >,
  file: File,
): Promise<ProviderUploadResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signed.apiKey);
  form.append("timestamp", String(signed.timestamp));
  form.append("signature", signed.signature);
  form.append("folder", signed.folder);
  form.append("public_id", signed.publicId);
  form.append("eager", signed.eager);
  form.append("allowed_formats", signed.allowedFormats);
  let response: Response;
  try {
    response = await fetch(signed.uploadUrl, { method: "POST", body: form });
  } catch {
    return {
      ok: false,
      message: "Could not reach the image service. Check your connection and try again.",
    };
  }
  if (!response.ok) {
    let body = "";
    try {
      body = await response.text();
    } catch {
      body = "";
    }
    return { ok: false, message: describeProviderRejection(response.status, body) };
  }
  return { ok: true };
}

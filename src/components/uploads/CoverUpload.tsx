"use client";

import { useId, useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { Button } from "@/components/ui/button";

export interface UploadedCover {
  assetId: string;
  url: string;
}

interface CoverUploadProps {
  value: UploadedCover | null;
  onChange: (value: UploadedCover | null) => void;
  /** Existing Zone id when replacing a cover on an existing Zone. */
  parentId?: string;
  error?: string;
}

interface SignedUpload {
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

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

function readDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image."));
    };
    image.src = url;
  });
}

/**
 * Zone cover upload: browser asks the server to sign an intent, uploads directly
 * to Cloudinary with the server-chosen public id/folder, then asks the server to
 * verify what was stored. Client never chooses public ids or folder paths.
 */
export function CoverUpload({ value, onChange, parentId, error }: CoverUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleFile(file: File) {
    setMessage(null);
    if (!ACCEPTED.includes(file.type)) {
      setMessage("Only JPG, PNG or WebP images are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("Images must be 5 MB or smaller.");
      return;
    }
    setBusy(true);
    try {
      let dimensions: { width: number; height: number };
      try {
        dimensions = await readDimensions(file);
      } catch {
        setMessage("Could not read that image. Try another file.");
        return;
      }
      const signed = await apiRequest<SignedUpload>("/api/v1/uploads/signature", {
        method: "POST",
        body: {
          purpose: "zone_cover",
          mimeType: file.type,
          sizeBytes: file.size,
          width: dimensions.width,
          height: dimensions.height,
          parentId: parentId ?? undefined,
        },
      });
      if (!signed.ok) {
        setMessage(firstFieldError(signed, "file") ?? signed.message);
        return;
      }
      const data = signed.data;
      const form = new FormData();
      form.append("file", file);
      form.append("api_key", data.apiKey);
      form.append("timestamp", String(data.timestamp));
      form.append("signature", data.signature);
      form.append("folder", data.folder);
      form.append("public_id", data.publicId);
      form.append("eager", data.eager);
      form.append("allowed_formats", data.allowedFormats);
      let uploadResponse: Response;
      try {
        uploadResponse = await fetch(data.uploadUrl, { method: "POST", body: form });
      } catch {
        setMessage("Upload failed. Check your connection and try again.");
        return;
      }
      if (!uploadResponse.ok) {
        setMessage("The image service rejected that upload. Try another image.");
        return;
      }
      const completed = await apiRequest<UploadedCover>("/api/v1/uploads/complete", {
        method: "POST",
        body: { assetId: data.assetId },
      });
      if (!completed.ok) {
        setMessage(firstFieldError(completed, "file") ?? completed.message);
        return;
      }
      onChange({ assetId: completed.data.assetId, url: completed.data.url });
      setMessage("Cover uploaded.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="cover-upload">
      <span className="label" id={`${inputId}-label`}>
        Cover image (optional)
      </span>
      {value ? (
        <div className="cover-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.url} alt="Zone cover preview" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange(null);
              setMessage(null);
            }}
            disabled={busy}
          >
            <Trash2 size={15} aria-hidden="true" />
            Remove cover
          </Button>
        </div>
      ) : (
        <div className="cover-empty">
          <ImagePlus size={20} aria-hidden="true" />
          <span>JPG, PNG or WebP up to 5 MB, at least 400×225 px. Location data is stripped.</span>
        </div>
      )}
      <div className="row">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-labelledby={`${inputId}-label`}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
        <Button
          type="button"
          variant="default"
          size="sm"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? "Uploading…" : value ? "Replace image" : "Upload cover"}
        </Button>
      </div>
      {message ? (
        <p className="field-hint" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

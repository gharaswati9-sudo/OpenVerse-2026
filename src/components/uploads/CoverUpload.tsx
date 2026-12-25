"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { uploadFileToProvider, type SignedUploadData } from "@/lib/uploads/client";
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
  const [localPreview, setLocalPreview] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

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
    setLocalPreview(URL.createObjectURL(file));
    setBusy(true);
    try {
      let dimensions: { width: number; height: number };
      try {
        dimensions = await readDimensions(file);
      } catch {
        setLocalPreview(null);
        setMessage("Could not read that image. Try another file.");
        return;
      }
      const signed = await apiRequest<SignedUploadData>("/api/v1/uploads/signature", {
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
        setLocalPreview(null);
        setMessage(firstFieldError(signed, "file") ?? signed.message);
        return;
      }
      const data = signed.data;
      const provider = await uploadFileToProvider(data, file);
      if (!provider.ok) {
        setLocalPreview(null);
        setMessage(provider.message);
        return;
      }
      const completed = await apiRequest<UploadedCover>("/api/v1/uploads/complete", {
        method: "POST",
        body: { assetId: data.assetId },
      });
      if (!completed.ok) {
        setLocalPreview(null);
        setMessage(firstFieldError(completed, "file") ?? completed.message);
        return;
      }
      onChange({ assetId: completed.data.assetId, url: completed.data.url });
      setLocalPreview(null);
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
      {value || localPreview ? (
        <div className="cover-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={localPreview ?? value?.url}
            alt={localPreview ? "Cover preview while uploading" : "Zone cover preview"}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setLocalPreview(null);
              onChange(null);
              setMessage(null);
            }}
            disabled={busy}
          >
            <Trash2 size={15} aria-hidden="true" />
            Remove cover
          </Button>
          {busy && localPreview ? <span className="field-hint">Uploading preview…</span> : null}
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

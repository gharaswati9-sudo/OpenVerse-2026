"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus } from "lucide-react";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { Button } from "@/components/ui/button";

interface EvidenceUploadProps {
  purpose: "problem_attachment" | "submission_evidence";
  parentId: string;
  label: string;
  maxMb?: number;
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
 * Attaches one image to an existing problem or editable submission using the
 * same signed-upload flow as Zone covers. The server authorizes the parent,
 * chooses the folder/public id, verifies the stored asset and links it.
 */
export function EvidenceUpload({ purpose, parentId, label, maxMb = 5 }: EvidenceUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleFile(file: File) {
    setMessage(null);
    if (!ACCEPTED.includes(file.type)) {
      setMessage("Only JPG, PNG or WebP images are allowed.");
      return;
    }
    if (file.size > maxMb * 1024 * 1024) {
      setMessage(`Images must be ${maxMb} MB or smaller.`);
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
          purpose,
          mimeType: file.type,
          sizeBytes: file.size,
          width: dimensions.width,
          height: dimensions.height,
          parentId,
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
      const completed = await apiRequest("/api/v1/uploads/complete", {
        method: "POST",
        body: { assetId: data.assetId },
      });
      if (!completed.ok) {
        setMessage(firstFieldError(completed, "file") ?? completed.message);
        return;
      }
      setMessage("Image attached. Location data is stripped.");
      router.refresh();
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="evidence-upload">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={label}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlus size={15} aria-hidden="true" />
        {busy ? "Uploading…" : label}
      </Button>
      <span className="field-hint">JPG, PNG or WebP up to {maxMb} MB.</span>
      {message ? (
        <p className="field-hint" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}

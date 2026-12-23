"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/client-api";

export function useConfigRequest() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(
    url: string,
    method: "POST" | "PATCH",
    body: unknown,
    success: string,
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await apiRequest(url, { method, body });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    setNotice(success);
    router.refresh();
    return true;
  }

  return { busy, notice, error, run };
}

export function RequestStatus({ notice, error }: { notice: string | null; error: string | null }) {
  return (
    <>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="field-success" role="status">
          {notice}
        </p>
      ) : null}
    </>
  );
}

export function parseObject(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function toIsoOrNull(value: string): string | null | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

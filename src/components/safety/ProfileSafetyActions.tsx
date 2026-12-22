"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban } from "lucide-react";
import { ReportForm } from "@/components/safety/ReportForm";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client-api";

interface ProfileSafetyActionsProps {
  userId: string;
  displayName: string;
}

/** Report or block a member from their public profile. */
export function ProfileSafetyActions({ userId, displayName }: ProfileSafetyActionsProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function block() {
    setBusy(true);
    setError(null);
    const result = await apiRequest("/api/v1/blocks", { method: "POST", body: { userId } });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="safety-actions">
        <ReportForm targetType="user" targetId={userId} />
        {confirming ? (
          <>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void block()}
              disabled={busy}
            >
              {busy ? "Blocking…" : `Yes, block ${displayName}`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(false)}
              disabled={busy}
            >
              Cancel
            </Button>
          </>
        ) : (
          <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(true)}>
            <Ban size={15} aria-hidden="true" />
            Block
          </Button>
        )}
      </div>
      {confirming ? (
        <p className="field-hint" style={{ margin: 0 }}>
          Blocking hides your profile from each other and stops contact. They are not told. You can
          unblock from Settings.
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

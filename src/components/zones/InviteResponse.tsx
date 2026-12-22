"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client-api";

interface InviteResponseProps {
  token: string;
  zoneSlug: string | null;
  alreadyMember: boolean;
}

export function InviteResponse({ token, zoneSlug, alreadyMember }: InviteResponseProps) {
  const router = useRouter();
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  async function respond(action: "accept" | "decline") {
    setBusy(action);
    setError(null);
    const result = await apiRequest<{ slug?: string; declined?: boolean }>(
      `/api/v1/invites/${token}`,
      {
        method: "POST",
        body: { action },
      },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (action === "accept") {
      const slug = result.data.slug ?? zoneSlug;
      router.push(slug ? `/zones/${slug}` : "/zones");
      router.refresh();
    } else {
      setDeclined(true);
      router.refresh();
    }
  }

  if (alreadyMember) {
    return (
      <div className="action-bar">
        <Button
          type="button"
          variant="primary"
          onClick={() => {
            router.push(zoneSlug ? `/zones/${zoneSlug}` : "/zones");
          }}
        >
          Open Zone
        </Button>
      </div>
    );
  }

  if (declined) {
    return (
      <p className="field-hint" role="status">
        You declined this invite. You can close this page.
      </p>
    );
  }

  return (
    <div className="stack">
      <div className="action-bar">
        <Button
          type="button"
          variant="primary"
          onClick={() => void respond("accept")}
          disabled={busy !== null}
        >
          {busy === "accept" ? "Joining…" : "Accept invite"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => void respond("decline")}
          disabled={busy !== null}
        >
          {busy === "decline" ? "Declining…" : "Decline"}
        </Button>
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

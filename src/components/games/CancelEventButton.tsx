"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import type { GameEventDetail } from "@/modules/games/types";

export function CancelEventButton({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <Button type="button" variant="danger" size="sm" onClick={() => setOpen(true)}>
        Cancel event
      </Button>
    );
  }

  async function cancel() {
    setBusy(true);
    setError(null);
    const result = await apiRequest<GameEventDetail>(`/api/v1/game-events/${eventId}/cancel`, {
      method: "POST",
      body: { reason },
    });
    setBusy(false);
    if (!result.ok) {
      setError(firstFieldError(result, "reason") ?? result.message);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <form
      className="cancel-event-form"
      aria-label="Cancel game event"
      onSubmit={(event) => {
        event.preventDefault();
        void cancel();
      }}
    >
      <div className="field">
        <Label htmlFor="cancel-event-reason">Reason shown to participants</Label>
        <Textarea
          id="cancel-event-reason"
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          disabled={busy}
          placeholder="Tell players why the event is cancelled."
        />
        {error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="row">
        <Button
          type="submit"
          variant="danger"
          size="sm"
          disabled={busy || reason.trim().length < 3}
        >
          {busy ? "Cancelling…" : "Confirm cancellation"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setOpen(false)}
          disabled={busy}
        >
          Keep event
        </Button>
      </div>
    </form>
  );
}

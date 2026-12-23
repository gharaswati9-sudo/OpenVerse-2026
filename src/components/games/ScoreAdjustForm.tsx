"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import type { AdjustScoreResult } from "@/modules/games/types";

interface ScoreAdjustFormProps {
  eventId: string;
  scoreId: string;
  currentScore: number;
  displayName: string;
}

export function ScoreAdjustForm({
  eventId,
  scoreId,
  currentScore,
  displayName,
}: ScoreAdjustFormProps) {
  const id = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [newScore, setNewScore] = useState(String(currentScore));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setNewScore(String(currentScore));
          setSuccess(false);
          setError(null);
          setOpen(true);
        }}
      >
        Adjust score
      </Button>
    );
  }

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiRequest<AdjustScoreResult>(
      `/api/v1/admin/games/events/${eventId}/scores/${scoreId}/adjust`,
      {
        method: "POST",
        body: { newScore: Number(newScore), reason },
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(
        firstFieldError(result, "newScore") ?? firstFieldError(result, "reason") ?? result.message,
      );
      return;
    }
    setOpen(false);
    setSuccess(true);
    router.refresh();
  }

  if (success) {
    return <span className="field-success">Score updated. Refresh to see the new rank.</span>;
  }

  return (
    <form
      className="score-adjust-form"
      aria-label={`Adjust score for ${displayName}`}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="field">
        <Label htmlFor={`${id}-score`}>New score for {displayName}</Label>
        <Input
          id={`${id}-score`}
          type="number"
          min={0}
          max={1_000_000}
          value={newScore}
          onChange={(event) => setNewScore(event.target.value)}
          disabled={busy}
        />
      </div>
      <div className="field">
        <Label htmlFor={`${id}-reason`}>Reason</Label>
        <Input
          id={`${id}-reason`}
          value={reason}
          maxLength={1000}
          onChange={(event) => setReason(event.target.value)}
          disabled={busy}
          placeholder="Verified bug in the original run"
        />
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="row">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={busy || reason.trim().length < 3 || Number.isNaN(Number(newScore))}
        >
          {busy ? "Saving…" : "Save adjustment"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setOpen(false)}
          disabled={busy}
        >
          Close
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { APPEAL_STATUS_LABELS, type AppealStatus } from "@/modules/moderation/policy";

interface AppealReviewFormProps {
  appealId: string;
  status: AppealStatus;
}

const REVIEW_OPTIONS: AppealStatus[] = ["reviewing", "upheld", "overturned", "dismissed"];

export function AppealReviewForm({ appealId, status }: AppealReviewFormProps) {
  const id = useId();
  const router = useRouter();
  const [nextStatus, setNextStatus] = useState<AppealStatus>(
    status === "open" ? "reviewing" : status,
  );
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    setNotice(null);
    const body: Record<string, unknown> = { status: nextStatus };
    if (note.trim()) body.resolutionNote = note.trim();
    const result = await apiRequest(`/api/v1/admin/appeals/${appealId}`, {
      method: "PATCH",
      body,
    });
    setBusy(false);
    if (!result.ok) {
      setError(firstFieldError(result, "resolutionNote") ?? result.message);
      return;
    }
    setNote("");
    setNotice(`Appeal marked ${APPEAL_STATUS_LABELS[nextStatus].toLowerCase()}.`);
    router.refresh();
  }

  return (
    <form
      className="admin-action-form"
      aria-label="Review appeal"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="field">
        <Label htmlFor={`${id}-status`}>Decision</Label>
        <Select
          id={`${id}-status`}
          value={nextStatus}
          onChange={(event) => setNextStatus(event.target.value as AppealStatus)}
          disabled={busy}
        >
          {REVIEW_OPTIONS.map((item) => (
            <option key={item} value={item}>
              {APPEAL_STATUS_LABELS[item]}
            </option>
          ))}
        </Select>
      </div>
      <div className="field">
        <Label htmlFor={`${id}-note`}>Resolution note</Label>
        <Textarea
          id={`${id}-note`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          maxLength={2000}
          disabled={busy}
        />
      </div>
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
      <div className="row">
        <Button type="submit" variant="primary" size="sm" disabled={busy}>
          {busy ? "Saving…" : "Save appeal review"}
        </Button>
      </div>
    </form>
  );
}

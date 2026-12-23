"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import {
  MODERATION_CASE_STATUSES,
  MODERATION_CASE_STATUS_LABELS,
  MODERATION_PRIORITIES,
  MODERATION_PRIORITY_LABELS,
  type ModerationCaseStatus,
  type ModerationPriority,
} from "@/modules/moderation/policy";

interface CaseUpdateFormProps {
  caseId: string;
  status: ModerationCaseStatus;
  priority: ModerationPriority;
  resolutionNote: string | null;
}

export function CaseUpdateForm({ caseId, status, priority, resolutionNote }: CaseUpdateFormProps) {
  const id = useId();
  const router = useRouter();
  const [nextStatus, setNextStatus] = useState<ModerationCaseStatus>(status);
  const [nextPriority, setNextPriority] = useState<ModerationPriority>(priority);
  const [note, setNote] = useState(resolutionNote ?? "");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    setNotice(null);
    const body: Record<string, unknown> = {
      status: nextStatus,
      priority: nextPriority,
    };
    if (note.trim()) body.resolutionNote = note.trim();
    const result = await apiRequest(`/api/v1/admin/cases/${caseId}`, {
      method: "PATCH",
      body,
    });
    setBusy(false);
    if (!result.ok) {
      setError(firstFieldError(result, "resolutionNote") ?? result.message);
      return;
    }
    setNotice("Case updated.");
    router.refresh();
  }

  return (
    <form
      className="admin-action-form"
      aria-label="Update case"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="admin-form-grid">
        <div className="field">
          <Label htmlFor={`${id}-status`}>Status</Label>
          <Select
            id={`${id}-status`}
            value={nextStatus}
            onChange={(event) => setNextStatus(event.target.value as ModerationCaseStatus)}
            disabled={busy}
          >
            {MODERATION_CASE_STATUSES.map((item) => (
              <option key={item} value={item}>
                {MODERATION_CASE_STATUS_LABELS[item]}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <Label htmlFor={`${id}-priority`}>Priority</Label>
          <Select
            id={`${id}-priority`}
            value={nextPriority}
            onChange={(event) => setNextPriority(event.target.value as ModerationPriority)}
            disabled={busy}
          >
            {MODERATION_PRIORITIES.map((item) => (
              <option key={item} value={item}>
                {MODERATION_PRIORITY_LABELS[item]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="field">
        <Label htmlFor={`${id}-note`}>Resolution note (required before closing)</Label>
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
          {busy ? "Saving…" : "Update case"}
        </Button>
      </div>
    </form>
  );
}

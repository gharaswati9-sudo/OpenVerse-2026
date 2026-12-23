"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { MODERATION_ACTION_LABELS, type ModerationActionType } from "@/modules/moderation/policy";

export interface AppealActionOption {
  id: string;
  actionType: ModerationActionType;
  reason: string;
  zoneName: string | null;
  createdAt: string;
  hasOpenAppeal: boolean;
}

export function AppealSubmitForm({ actions }: { actions: AppealActionOption[] }) {
  const id = useId();
  const router = useRouter();
  const appealable = actions.filter((action) => !action.hasOpenAppeal);
  const [actionId, setActionId] = useState(appealable[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (appealable.length === 0) {
    return (
      <p className="field-hint" role="status">
        You have no moderation actions available to appeal.
      </p>
    );
  }

  async function submit() {
    if (reason.trim().length < 10) {
      setError("Explain your appeal in at least 10 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await apiRequest("/api/v1/appeals", {
      method: "POST",
      body: { actionId, reason: reason.trim() },
    });
    setBusy(false);
    if (!result.ok) {
      setError(firstFieldError(result, "reason") ?? result.message);
      return;
    }
    setReason("");
    setNotice("Appeal submitted. You can follow its status on this page.");
    router.refresh();
  }

  return (
    <form
      className="admin-action-form"
      aria-label="Submit an appeal"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="field">
        <Label htmlFor={`${id}-action`}>Moderation action</Label>
        <Select
          id={`${id}-action`}
          value={actionId}
          onChange={(event) => setActionId(event.target.value)}
          disabled={busy}
        >
          {appealable.map((action) => (
            <option key={action.id} value={action.id}>
              {MODERATION_ACTION_LABELS[action.actionType]}
              {action.zoneName ? ` · ${action.zoneName}` : ""}
            </option>
          ))}
        </Select>
      </div>
      <div className="field">
        <Label htmlFor={`${id}-reason`}>Why should this be reviewed?</Label>
        <Textarea
          id={`${id}-reason`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Share context, corrections or evidence for the reviewer."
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
        <Button type="submit" variant="primary" size="sm" disabled={busy || !actionId}>
          {busy ? "Submitting…" : "Submit appeal"}
        </Button>
      </div>
    </form>
  );
}

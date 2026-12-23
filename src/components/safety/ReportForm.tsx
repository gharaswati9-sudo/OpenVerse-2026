"use client";

import { useId, useState } from "react";
import { Flag } from "lucide-react";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/input";
import { REPORT_REASONS, REPORT_REASON_LABELS } from "@/modules/safety/policy";

interface ReportFormProps {
  targetType: "user" | "zone" | "activity" | "problem";
  targetId: string;
  /** Small inline toggle button label. */
  triggerLabel?: string;
  compact?: boolean;
}

/** Reports intake shared by profiles, Zones and activities. The reporter is never shown to the reported user. */
export function ReportForm({
  targetType,
  targetId,
  triggerLabel = "Report",
  compact,
}: ReportFormProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("harassment");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={triggerLabel}
        title={triggerLabel}
      >
        <Flag size={15} aria-hidden="true" />
        {compact ? null : triggerLabel}
      </Button>
    );
  }

  async function submit() {
    setBusy(true);
    setMessage(null);
    const result = await apiRequest("/api/v1/reports", {
      method: "POST",
      body: { targetType, targetId, reason, details: details.trim() || undefined },
    });
    setBusy(false);
    if (!result.ok) {
      setMessage({ tone: "error", text: firstFieldError(result, "details") ?? result.message });
      return;
    }
    setMessage({
      tone: "success",
      text: "Report received. Your identity stays hidden from the person you reported.",
    });
    setDetails("");
  }

  return (
    <form
      className="report-form"
      aria-label="Report form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="field">
        <Label htmlFor={`${id}-reason`}>Reason</Label>
        <Select
          id={`${id}-reason`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          disabled={busy}
        >
          {REPORT_REASONS.map((item) => (
            <option key={item} value={item}>
              {REPORT_REASON_LABELS[item]}
            </option>
          ))}
        </Select>
      </div>
      <div className="field">
        <Label htmlFor={`${id}-details`}>What happened? (optional)</Label>
        <Textarea
          id={`${id}-details`}
          value={details}
          maxLength={1000}
          rows={3}
          onChange={(event) => setDetails(event.target.value)}
          disabled={busy}
          placeholder="Share only what helps a moderator understand."
        />
      </div>
      {message ? (
        <p
          className={message.tone === "success" ? "field-success" : "field-error"}
          role={message.tone === "success" ? "status" : "alert"}
        >
          {message.text}
        </p>
      ) : null}
      <div className="row">
        <Button type="submit" variant="danger" size="sm" disabled={busy}>
          {busy ? "Sending…" : "Send report"}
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

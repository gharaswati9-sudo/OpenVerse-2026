"use client";

import { useId, useState } from "react";
import { Flag } from "lucide-react";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/input";
import { REPORT_REASONS, REPORT_REASON_LABELS } from "@/modules/safety/policy";

/** Reports a game event through the shared reports inbox. */
export function GameReport({ eventId }: { eventId: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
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
        aria-label="Report this game event"
      >
        <Flag size={15} aria-hidden="true" />
        Report event
      </Button>
    );
  }

  async function submit() {
    setBusy(true);
    setMessage(null);
    const result = await apiRequest("/api/v1/reports", {
      method: "POST",
      body: {
        targetType: "game_event",
        targetId: eventId,
        reason,
        details: details.trim() || undefined,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setMessage({ tone: "error", text: firstFieldError(result, "details") ?? result.message });
      return;
    }
    setMessage({
      tone: "success",
      text: "Report received. Your identity stays hidden from other players.",
    });
    setDetails("");
  }

  return (
    <form
      className="report-form"
      aria-label="Report game event"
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

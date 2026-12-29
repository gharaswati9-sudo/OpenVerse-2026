"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CalendarX, UserCheck } from "lucide-react";
import { ReportForm } from "@/components/safety/ReportForm";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import type { ActivityDetail, ActivityParticipantView } from "@/modules/activities/types";

interface ActivityActionsProps {
  activity: ActivityDetail;
}

/** RSVP, cancel RSVP, cancel activity and manual attendance for an activity page. */
export function ActivityActions({ activity }: ActivityActionsProps) {
  const router = useRouter();
  const [saving, setBusy] = useState<string | null>(null);
  const [refreshing, startTransition] = useTransition();
  const busy = refreshing ? "refreshing" : saving;
  const refresh = () => startTransition(() => router.refresh());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const participants = activity.participants ?? [];

  async function rsvp() {
    setBusy("rsvp");
    setError(null);
    setNotice(null);
    const result = await apiRequest(`/api/v1/activities/${activity.id}/rsvp`, { method: "POST" });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice("You are going. The exact venue or join link may now be visible below.");
    refresh();
  }

  async function cancelRsvp() {
    const releasing = activity.viewerRsvp === "going";
    if (releasing && !window.confirm("Cancel your RSVP for this activity?")) return;
    setBusy("cancel-rsvp");
    setError(null);
    setNotice(null);
    const result = await apiRequest(`/api/v1/activities/${activity.id}/rsvp`, {
      method: releasing ? "DELETE" : "PUT",
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice(releasing ? "Your RSVP was cancelled." : "Response saved.");
    refresh();
  }

  async function cancelActivity() {
    setBusy("cancel-activity");
    setError(null);
    setNotice(null);
    const result = await apiRequest(`/api/v1/activities/${activity.id}/cancel`, {
      method: "POST",
      body: { reason: cancelReason },
    });
    setBusy(null);
    if (!result.ok) {
      setError(firstFieldError(result, "reason") ?? result.message);
      return;
    }
    setCancelOpen(false);
    setCancelReason("");
    setNotice("Activity cancelled. Everyone with a going RSVP can see the reason.");
    refresh();
  }

  async function toggleAttendance(participant: ActivityParticipantView) {
    const next = !participant.attended;
    setBusy(`attendance-${participant.userId}`);
    setError(null);
    const result = await apiRequest(`/api/v1/activities/${activity.id}/attendance`, {
      method: "POST",
      body: { userId: participant.userId, attended: next },
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    refresh();
  }

  const canRsvp = activity.viewerCanRsvp && activity.status === "published";
  const going = activity.status === "published" && activity.viewerRsvp === "going";

  return (
    <div className="stack">
      {activity.status === "published" && (canRsvp || going) ? (
        <p className="field-hint">Will you be there? Saying yes reserves a spot and adds your name to the guest list.</p>
      ) : null}
      <div className="action-bar">
        {canRsvp && !going ? (
          <Button
            type="button"
            variant="primary"
            onClick={() => void rsvp()}
            disabled={busy !== null || !activity.viewerCanRsvp}
          >
            <UserCheck size={16} aria-hidden="true" />
            {busy === "rsvp" ? "Saving…" : "RSVP — I'm going"}
          </Button>
        ) : null}
        {going ? <span className="tag tag-success">You are going</span> : null}
        {activity.status === "published" && activity.viewerRsvp === "cancelled" ? (
          <span className="tag tag-ink">Not going</span>
        ) : canRsvp && !going ? (
          <Button type="button" variant="ghost" disabled={busy !== null} onClick={() => void cancelRsvp()}>
            I can&apos;t make it
          </Button>
        ) : null}
        {going && activity.status === "published" ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void cancelRsvp()}
            disabled={busy !== null}
          >
            Cancel my RSVP
          </Button>
        ) : null}
        {activity.viewerCanManage && activity.status === "published" ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => setCancelOpen((current) => !current)}
            disabled={busy !== null}
            aria-expanded={cancelOpen}
          >
            <CalendarX size={15} aria-hidden="true" />
            Cancel activity
          </Button>
        ) : null}
      </div>

      {!activity.viewerCanRsvp && activity.rsvpBlockedReason && activity.status === "published" ? (
        <p className="field-hint" role="status" style={{ margin: 0 }}>
          {activity.rsvpBlockedReason}
        </p>
      ) : null}

      {cancelOpen && activity.viewerCanManage ? (
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            void cancelActivity();
          }}
        >
          <Label htmlFor="cancel-reason">Reason for cancelling</Label>
          <Textarea
            id="cancel-reason"
            rows={3}
            maxLength={300}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            placeholder="Tell attendees why this activity is being cancelled."
            disabled={busy !== null}
          />
          <div className="action-bar">
            <Button type="submit" variant="danger" size="sm" disabled={busy !== null}>
              {busy === "cancel-activity" ? "Cancelling…" : "Confirm cancellation"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCancelOpen(false)}
              disabled={busy !== null}
            >
              Keep activity
            </Button>
          </div>
        </form>
      ) : null}

      {notice ? (
        <p className="field-success" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}

      {activity.viewerCanManage && activity.status === "published" ? (
        <div className="stack" style={{ gap: 10 }}>
          <div>
            <h3 style={{ margin: 0 }}>Who&apos;s going ({participants.length})</h3>
            <p className="field-hint" style={{ margin: 0 }}>
              These people said yes. Mark attendance when they arrive. Select Attended again to undo.
            </p>
            <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={refresh}>
              {refreshing ? "Refreshing…" : "Refresh guest list"}
            </Button>
          </div>
          {participants.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Nobody has said yes yet.
            </p>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {participants.map((participant) => (
                <div className="attendance-row" key={participant.userId}>
                  <span>
                    <strong>{participant.displayName}</strong>{" "}
                    <small className="muted">@{participant.username}</small>
                  </span>
                  <Button
                    type="button"
                    variant={participant.attended ? "primary" : "default"}
                    size="sm"
                    onClick={() => void toggleAttendance(participant)}
                    disabled={busy !== null}
                    aria-pressed={Boolean(participant.attended)}
                  >
                    {participant.attended ? <Check size={14} aria-hidden="true" /> : null}
                    {participant.attended ? "Attended" : "Mark attended"}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {!activity.isOrganizer ? (
        <div className="safety-actions">
          <ReportForm targetType="activity" targetId={activity.id} />
        </div>
      ) : null}
    </div>
  );
}

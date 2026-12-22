"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellOff, BellRing, LogOut, Settings, UserPlus } from "lucide-react";
import { ReportForm } from "@/components/safety/ReportForm";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { formatUtcDate } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ZoneDetail } from "@/modules/zones/types";

interface ZoneActionsProps {
  zone: ZoneDetail;
}

/** Join, request, leave, mute and report actions for a Zone page. */
export function ZoneActions({ zone }: ZoneActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState(zone.viewerMuted);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestMessage, setRequestMessage] = useState("");

  const canManage =
    zone.viewerCanEdit ||
    zone.viewerCanModerate ||
    zone.viewerCanConfigurePermissions ||
    zone.viewerCanInvite;

  async function join() {
    if (zone.joinAction === "request" && !requestOpen) {
      setRequestOpen(true);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await apiRequest<{ status: "joined" | "pending" | "already_member" }>(
      `/api/v1/zones/${zone.slug}/join`,
      {
        method: "POST",
        body: { message: requestMessage.trim() || undefined },
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(firstFieldError(result, "message") ?? result.message);
      return;
    }
    setRequestOpen(false);
    setRequestMessage("");
    setNotice(
      result.data.status === "pending"
        ? "Request sent. A moderator will review it."
        : "You joined this Zone.",
    );
    router.refresh();
  }

  async function leave() {
    if (!window.confirm(`Leave ${zone.name}?`)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await apiRequest(`/api/v1/zones/${zone.slug}/leave`, { method: "POST" });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice("You left this Zone.");
    router.refresh();
  }

  async function cancelRequest() {
    if (!zone.viewerPendingRequest) return;
    setBusy(true);
    setError(null);
    const result = await apiRequest(
      `/api/v1/zones/${zone.slug}/join-requests/${zone.viewerPendingRequest.id}`,
      { method: "DELETE" },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice("Join request cancelled.");
    router.refresh();
  }

  async function toggleMute() {
    setBusy(true);
    setError(null);
    const next = !muted;
    const result = await apiRequest(`/api/v1/zones/${zone.slug}/mute`, {
      method: next ? "POST" : "DELETE",
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setMuted(next);
    setNotice(next ? "Zone muted. It is hidden from your Radar and lists." : "Zone unmuted.");
  }

  return (
    <div className="stack">
      <div className="action-bar">
        {zone.joinAction === "join" ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => void join()}
            disabled={busy}
          >
            <UserPlus size={15} aria-hidden="true" />
            {busy ? "Working…" : "Join Zone"}
          </Button>
        ) : null}
        {zone.joinAction === "request" ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => void join()}
            disabled={busy}
          >
            <UserPlus size={15} aria-hidden="true" />
            Request to join
          </Button>
        ) : null}
        {zone.joinAction === "pending" ? (
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => void cancelRequest()}
            disabled={busy}
          >
            Cancel join request
          </Button>
        ) : null}
        {zone.joinAction === "closed" && !zone.viewerRole ? (
          <p className="field-hint" style={{ margin: 0 }}>
            {zone.archived
              ? "This Zone is archived and not accepting members."
              : zone.visibility === "private"
                ? "This Zone is private. Ask a member for an invite link."
                : "This Zone is invite-only. Ask a member for an invite link."}
          </p>
        ) : null}
        {zone.viewerCanLeave ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void leave()}
            disabled={busy}
          >
            <LogOut size={15} aria-hidden="true" />
            Leave
          </Button>
        ) : null}
        {!zone.viewerRole ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void toggleMute()}
            disabled={busy}
          >
            {muted ? (
              <BellRing size={15} aria-hidden="true" />
            ) : (
              <BellOff size={15} aria-hidden="true" />
            )}
            {muted ? "Unmute Zone" : "Mute Zone"}
          </Button>
        ) : null}
        {canManage ? (
          <Link
            href={`/zones/${zone.slug}/manage`}
            className={cn(buttonVariants({ variant: "default", size: "sm" }))}
          >
            <Settings size={15} aria-hidden="true" />
            Manage Zone
          </Link>
        ) : null}
      </div>

      {zone.joinAction === "pending" && zone.viewerPendingRequest ? (
        <p className="field-hint" role="status">
          Your request is waiting for a moderator since{" "}
          {formatUtcDate(zone.viewerPendingRequest.createdAt)}.
          {zone.viewerPendingRequest.message
            ? ` Message: ${zone.viewerPendingRequest.message}`
            : ""}
        </p>
      ) : null}

      {requestOpen && zone.joinAction === "request" ? (
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            void join();
          }}
        >
          <label className="label" htmlFor="join-message">
            Message to moderators (optional)
          </label>
          <Textarea
            id="join-message"
            rows={3}
            maxLength={300}
            value={requestMessage}
            onChange={(event) => setRequestMessage(event.target.value)}
            placeholder="Share why you want to join this Zone."
            disabled={busy}
          />
          <div className="action-bar">
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              {busy ? "Sending…" : "Send request"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRequestOpen(false)}
              disabled={busy}
            >
              Cancel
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

      {!zone.viewerRole ? (
        <div className="safety-actions">
          <ReportForm targetType="zone" targetId={zone.id} />
        </div>
      ) : null}
    </div>
  );
}

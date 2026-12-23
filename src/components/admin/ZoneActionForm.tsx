"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import {
  MODERATION_ACTION_LABELS,
  type ModerationActionType,
  type ModerationTargetType,
} from "@/modules/moderation/policy";

const ZONE_ACTIONS: ModerationActionType[] = [
  "hide_content",
  "remove_content",
  "warn",
  "remove_member",
  "restrict_zone",
  "note",
];

const TARGET_TYPES: ModerationTargetType[] = [
  "activity",
  "problem",
  "post",
  "comment",
  "quest",
  "submission",
  "game_event",
  "user",
  "zone",
];

export function ZoneActionForm() {
  const id = useId();
  const router = useRouter();
  const [actionType, setActionType] = useState<ModerationActionType>("warn");
  const [zoneId, setZoneId] = useState("");
  const [targetType, setTargetType] = useState<ModerationTargetType>("user");
  const [targetId, setTargetId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const needsExpiry = actionType === "restrict_zone";
  const needsMember = actionType === "remove_member" || actionType === "restrict_zone";
  const hidesContent = actionType === "hide_content" || actionType === "remove_content";

  async function submit() {
    if (!zoneId.trim()) {
      setError("Enter the Zone ID.");
      return;
    }
    if (!targetId.trim() && !memberId.trim()) {
      setError("Enter the target ID.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Give a reason of at least 3 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const body: Record<string, unknown> = {
      actionType,
      reason: reason.trim(),
      zoneId: zoneId.trim(),
      targetType: hidesContent ? targetType : targetType === "user" ? "user" : targetType,
      targetId: hidesContent ? targetId.trim() : targetId.trim() || undefined,
    };
    if (needsMember || targetType === "user") {
      body.targetUserId = memberId.trim() || targetId.trim();
    }
    if (needsExpiry) {
      if (!expiresAt) {
        setBusy(false);
        setError("Choose an expiry time.");
        return;
      }
      body.expiresAt = new Date(expiresAt).toISOString();
    }
    const result = await apiRequest("/api/v1/moderation/actions", { method: "POST", body });
    setBusy(false);
    if (!result.ok) {
      setError(
        firstFieldError(result, "reason") ??
          firstFieldError(result, "zoneId") ??
          firstFieldError(result, "expiresAt") ??
          firstFieldError(result, "targetUserId") ??
          result.message,
      );
      return;
    }
    setReason("");
    setExpiresAt("");
    setNotice(`${MODERATION_ACTION_LABELS[actionType]} recorded within your Zone scope.`);
    router.refresh();
  }

  return (
    <form
      className="admin-action-form"
      aria-label="Zone moderation action"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="admin-form-grid">
        <div className="field">
          <Label htmlFor={`${id}-action`}>Action</Label>
          <Select
            id={`${id}-action`}
            value={actionType}
            onChange={(event) => setActionType(event.target.value as ModerationActionType)}
            disabled={busy}
          >
            {ZONE_ACTIONS.map((item) => (
              <option key={item} value={item}>
                {MODERATION_ACTION_LABELS[item]}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <Label htmlFor={`${id}-zone`}>Zone ID</Label>
          <Input
            id={`${id}-zone`}
            value={zoneId}
            onChange={(event) => setZoneId(event.target.value)}
            placeholder="Zone UUID"
            disabled={busy}
          />
        </div>
        <div className="field">
          <Label htmlFor={`${id}-target-type`}>Target type</Label>
          <Select
            id={`${id}-target-type`}
            value={targetType}
            onChange={(event) => setTargetType(event.target.value as ModerationTargetType)}
            disabled={busy}
          >
            {TARGET_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <Label htmlFor={`${id}-target-id`}>Target ID</Label>
          <Input
            id={`${id}-target-id`}
            value={targetId}
            onChange={(event) => setTargetId(event.target.value)}
            placeholder="UUID"
            disabled={busy}
          />
        </div>
        {needsMember ? (
          <div className="field">
            <Label htmlFor={`${id}-member`}>Member user ID</Label>
            <Input
              id={`${id}-member`}
              value={memberId}
              onChange={(event) => setMemberId(event.target.value)}
              placeholder="UUID (defaults to target ID for users)"
              disabled={busy}
            />
          </div>
        ) : null}
        {needsExpiry ? (
          <div className="field">
            <Label htmlFor={`${id}-expiry`}>Restrict until</Label>
            <Input
              id={`${id}-expiry`}
              type="datetime-local"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
              disabled={busy}
            />
          </div>
        ) : null}
      </div>
      <div className="field">
        <Label htmlFor={`${id}-reason`}>Reason</Label>
        <Textarea
          id={`${id}-reason`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={2}
          maxLength={1000}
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
        <Button type="submit" variant="danger" size="sm" disabled={busy}>
          {busy ? "Recording…" : "Record Zone action"}
        </Button>
      </div>
    </form>
  );
}

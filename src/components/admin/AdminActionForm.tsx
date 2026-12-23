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

interface AdminActionFormProps {
  actions: ModerationActionType[];
  caseId?: string;
  targetType?: ModerationTargetType;
  targetId?: string;
  targetUserId?: string | null;
  defaultZoneId?: string | null;
  compact?: boolean;
  title?: string;
}

const EXPIRY_ACTIONS = new Set<ModerationActionType>([
  "suspend_account",
  "restrict_discovery",
  "restrict_zone",
]);

const ZONE_ACTIONS = new Set<ModerationActionType>(["remove_member", "restrict_zone"]);

const USER_ACTIONS = new Set<ModerationActionType>([
  "warn",
  "remove_member",
  "restrict_zone",
  "suspend_account",
  "restrict_discovery",
]);

export function AdminActionForm({
  actions,
  caseId,
  targetType,
  targetId,
  targetUserId,
  defaultZoneId,
  compact,
  title = "Take moderation action",
}: AdminActionFormProps) {
  const id = useId();
  const router = useRouter();
  const [actionType, setActionType] = useState<ModerationActionType>(actions[0] ?? "note");
  const [reason, setReason] = useState("");
  const [memberId, setMemberId] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const needsExpiry = EXPIRY_ACTIONS.has(actionType);
  const needsZone = ZONE_ACTIONS.has(actionType) && !defaultZoneId;
  const needsMember = USER_ACTIONS.has(actionType) && !targetUserId;

  async function submit() {
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3) {
      setError("Give a reason of at least 3 characters.");
      return;
    }
    if (needsMember && !memberId.trim()) {
      setError("Enter the member user ID for this action.");
      return;
    }
    if (needsZone && !zoneId.trim()) {
      setError("Enter the Zone ID for this action.");
      return;
    }
    if (needsExpiry && !expiresAt) {
      setError("Choose an expiry time for this action.");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    const body: Record<string, unknown> = {
      actionType,
      reason: trimmedReason,
    };
    if (caseId) body.caseId = caseId;
    if (targetType) body.targetType = targetType;
    if (targetId) body.targetId = targetId;
    const resolvedMember = targetUserId ?? (memberId.trim() || undefined);
    if (resolvedMember) body.targetUserId = resolvedMember;
    const resolvedZone = defaultZoneId ?? (zoneId.trim() || undefined);
    if (resolvedZone) body.zoneId = resolvedZone;
    if (needsExpiry) body.expiresAt = new Date(expiresAt).toISOString();

    const url = caseId ? `/api/v1/admin/cases/${caseId}/actions` : "/api/v1/admin/actions";
    const result = await apiRequest(url, { method: "POST", body });
    setBusy(false);
    if (!result.ok) {
      setError(
        firstFieldError(result, "reason") ??
          firstFieldError(result, "expiresAt") ??
          firstFieldError(result, "zoneId") ??
          firstFieldError(result, "targetUserId") ??
          result.message,
      );
      return;
    }
    setReason("");
    setExpiresAt("");
    setMemberId("");
    setNotice(`${MODERATION_ACTION_LABELS[actionType]} recorded.`);
    router.refresh();
  }

  return (
    <form
      className={compact ? "admin-action-form admin-action-compact" : "admin-action-form"}
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="admin-form-head">
        <h3>{title}</h3>
      </div>
      <div className="admin-form-grid">
        <div className="field">
          <Label htmlFor={`${id}-action`}>Action</Label>
          <Select
            id={`${id}-action`}
            value={actionType}
            onChange={(event) => setActionType(event.target.value as ModerationActionType)}
            disabled={busy}
          >
            {actions.map((item) => (
              <option key={item} value={item}>
                {MODERATION_ACTION_LABELS[item]}
              </option>
            ))}
          </Select>
        </div>
        {needsMember ? (
          <div className="field">
            <Label htmlFor={`${id}-member`}>Member user ID</Label>
            <Input
              id={`${id}-member`}
              value={memberId}
              onChange={(event) => setMemberId(event.target.value)}
              placeholder="UUID"
              disabled={busy}
            />
          </div>
        ) : null}
        {needsZone ? (
          <div className="field">
            <Label htmlFor={`${id}-zone`}>Zone ID</Label>
            <Input
              id={`${id}-zone`}
              value={zoneId}
              onChange={(event) => setZoneId(event.target.value)}
              placeholder="UUID"
              disabled={busy}
            />
          </div>
        ) : null}
        {needsExpiry ? (
          <div className="field">
            <Label htmlFor={`${id}-expiry`}>Expires at (UTC)</Label>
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
        <Label htmlFor={`${id}-reason`}>Reason (recorded in audit log)</Label>
        <Textarea
          id={`${id}-reason`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={2}
          maxLength={1000}
          placeholder="State the evidence and why this action is proportionate."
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
          {busy ? "Recording…" : "Record action"}
        </Button>
      </div>
    </form>
  );
}

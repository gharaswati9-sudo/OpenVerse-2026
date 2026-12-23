import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { CaseUpdateForm } from "@/components/admin/CaseUpdateForm";
import { formatDateTime, shortId } from "@/components/admin/format";
import { Badge } from "@/components/ui/badge";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import {
  APPEAL_STATUS_LABELS,
  canModeratePlatform,
  MODERATION_ACTION_LABELS,
  MODERATION_CASE_STATUS_LABELS,
  MODERATION_PRIORITY_LABELS,
  MODERATION_TARGET_LABELS,
  type ModerationActionType,
} from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "Moderation case",
};

interface CaseDetailPageProps {
  params: Promise<{ id: string }>;
}

const HIDEABLE_TYPES = new Set([
  "activity",
  "problem",
  "post",
  "comment",
  "quest",
  "submission",
  "game_event",
]);

export default async function AdminCaseDetailPage({ params }: CaseDetailPageProps) {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const { id } = await params;
  const detail = await moderationService.getCaseDetail(session.userId, id);

  const actions: ModerationActionType[] = [
    ...(HIDEABLE_TYPES.has(detail.targetType)
      ? (["hide_content", "remove_content"] as ModerationActionType[])
      : []),
    "warn",
    ...(detail.targetType !== "zone"
      ? (["remove_member", "restrict_zone"] as ModerationActionType[])
      : []),
    "suspend_account",
    "restrict_discovery",
    "escalate",
    "dismiss",
    "note",
  ];

  const targetUserId =
    detail.targetType === "user" ? detail.targetId : (detail.target.ownerId ?? undefined);
  const defaultZoneId =
    detail.targetType === "zone" ? detail.targetId : (detail.target.zoneId ?? undefined);

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <Link href="/admin/cases" className="text-link">
            ← All cases
          </Link>
          <p className="admin-eyebrow">Case #{shortId(detail.id)}</p>
          <h1>
            {MODERATION_TARGET_LABELS[detail.targetType]} {shortId(detail.targetId)}
          </h1>
          <div className="zone-tags">
            <Badge tone="coral">{MODERATION_CASE_STATUS_LABELS[detail.status]}</Badge>
            <Badge tone={detail.priority === "urgent" ? "danger" : "sun"}>
              Priority: {MODERATION_PRIORITY_LABELS[detail.priority]}
            </Badge>
          </div>
        </div>
      </div>

      <div className="admin-detail-grid">
        <section className="admin-panel" aria-labelledby="case-target-title">
          <h2 id="case-target-title">Target and report</h2>
          <dl className="admin-dl">
            <div>
              <dt>Target</dt>
              <dd>
                {MODERATION_TARGET_LABELS[detail.targetType]} · {detail.targetId}
              </dd>
            </div>
            <div>
              <dt>Label</dt>
              <dd>{detail.target.exists ? (detail.target.label ?? "—") : "Target not found"}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{detail.target.status ?? "—"}</dd>
            </div>
            <div>
              <dt>Owner</dt>
              <dd>
                {detail.target.ownerId ? (
                  <Link href={`/admin/users?q=${detail.target.ownerId}`} className="text-link">
                    {detail.target.ownerId}
                  </Link>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt>Zone</dt>
              <dd>{detail.target.zoneId ?? "—"}</dd>
            </div>
            <div>
              <dt>Report reason</dt>
              <dd>
                {detail.reportReason
                  ? detail.reportReason.replaceAll("_", " ")
                  : "No linked report"}
              </dd>
            </div>
            <div>
              <dt>Report details</dt>
              <dd>{detail.reportDetails ?? "—"}</dd>
            </div>
            <div>
              <dt>Reporter identity</dt>
              <dd>
                <span className="muted">Private to moderation — not shown to reported users.</span>
              </dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{formatDateTime(detail.createdAt)}</dd>
            </div>
            <div>
              <dt>Closed</dt>
              <dd>{formatDateTime(detail.closedAt)}</dd>
            </div>
          </dl>
        </section>

        <section className="admin-panel" aria-labelledby="case-update-title">
          <h2 id="case-update-title">Update case</h2>
          <CaseUpdateForm
            caseId={detail.id}
            status={detail.status}
            priority={detail.priority}
            resolutionNote={detail.resolutionNote}
          />
        </section>
      </div>

      <section className="admin-panel" aria-labelledby="case-action-title">
        <h2 id="case-action-title">Take action</h2>
        <AdminActionForm
          caseId={detail.id}
          actions={actions}
          targetType={detail.targetType}
          targetId={detail.targetId}
          targetUserId={targetUserId}
          defaultZoneId={defaultZoneId}
        />
      </section>

      <div className="admin-detail-grid">
        <section className="admin-panel" aria-labelledby="case-history-title">
          <h2 id="case-history-title">Action history</h2>
          {detail.actions.length === 0 ? (
            <p className="muted">No actions recorded for this case yet.</p>
          ) : (
            <ul className="admin-action-list">
              {detail.actions.map((action) => (
                <li key={action.id} className="admin-action-item">
                  <div className="admin-action-head">
                    <strong>{MODERATION_ACTION_LABELS[action.actionType]}</strong>
                    <span className="muted">{formatDateTime(action.createdAt)}</span>
                  </div>
                  <p className="field-hint">
                    By{" "}
                    {action.actorUsername
                      ? `@${action.actorUsername}`
                      : shortId(action.actorId ?? "system")}
                    {action.targetUserId ? ` · Member ${shortId(action.targetUserId)}` : ""}
                    {action.expiresAt ? ` · Expires ${formatDateTime(action.expiresAt)}` : ""}
                  </p>
                  <p>{action.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-panel" aria-labelledby="case-appeals-title">
          <h2 id="case-appeals-title">Related appeals</h2>
          {detail.appeals.length === 0 ? (
            <p className="muted">No appeals linked to this case.</p>
          ) : (
            <ul className="admin-action-list">
              {detail.appeals.map((appeal) => (
                <li key={appeal.id} className="admin-action-item">
                  <div className="admin-action-head">
                    <Link href={`/admin/appeals/${appeal.id}`} className="text-link">
                      <strong>Appeal #{shortId(appeal.id)}</strong>
                    </Link>
                    <span className="tag tag-lilac">{APPEAL_STATUS_LABELS[appeal.status]}</span>
                  </div>
                  <p className="field-hint">
                    {appeal.username ? `@${appeal.username}` : "Member"} ·{" "}
                    {MODERATION_ACTION_LABELS[appeal.actionType]} ·{" "}
                    {formatDateTime(appeal.createdAt)}
                  </p>
                  <p>{appeal.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

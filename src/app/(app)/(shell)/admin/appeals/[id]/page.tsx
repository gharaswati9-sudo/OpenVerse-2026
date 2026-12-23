import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppealReviewForm } from "@/components/admin/AppealReviewForm";
import { formatDateTime, shortId } from "@/components/admin/format";
import { Badge } from "@/components/ui/badge";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import {
  APPEAL_STATUS_LABELS,
  canModeratePlatform,
  isFinalAppealStatus,
  MODERATION_ACTION_LABELS,
} from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "Appeal detail",
};

interface AppealDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminAppealDetailPage({ params }: AppealDetailPageProps) {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const { id } = await params;
  const appeal = await moderationService.getAppealDetail(session.userId, id);
  const closed = isFinalAppealStatus(appeal.status);

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <Link href="/admin/appeals" className="text-link">
            ← Appeal queue
          </Link>
          <p className="admin-eyebrow">Appeal #{shortId(appeal.id)}</p>
          <h1>Appeal by {appeal.displayName ?? appeal.username ?? "member"}</h1>
          <div className="zone-tags">
            <Badge tone="lilac">{APPEAL_STATUS_LABELS[appeal.status]}</Badge>
          </div>
        </div>
      </div>

      <div className="admin-detail-grid">
        <section className="admin-panel" aria-labelledby="appeal-detail-title">
          <h2 id="appeal-detail-title">Appeal details</h2>
          <dl className="admin-dl">
            <div>
              <dt>Member</dt>
              <dd>
                {appeal.displayName ?? "Member"}
                {appeal.username ? ` (@${appeal.username})` : ""}
              </dd>
            </div>
            <div>
              <dt>Action</dt>
              <dd>{MODERATION_ACTION_LABELS[appeal.actionType]}</dd>
            </div>
            <div>
              <dt>Original reason</dt>
              <dd>{appeal.actionReason}</dd>
            </div>
            <div>
              <dt>Target</dt>
              <dd>
                {appeal.actionTargetType
                  ? `${appeal.actionTargetType} ${appeal.actionTargetId ? shortId(appeal.actionTargetId) : ""}`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>Action expiry</dt>
              <dd>{formatDateTime(appeal.actionExpiresAt)}</dd>
            </div>
            <div>
              <dt>Appeal reason</dt>
              <dd>{appeal.reason}</dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>{formatDateTime(appeal.createdAt)}</dd>
            </div>
            <div>
              <dt>Reviewed by</dt>
              <dd>{appeal.reviewerUsername ? `@${appeal.reviewerUsername}` : "—"}</dd>
            </div>
            <div>
              <dt>Resolution note</dt>
              <dd>{appeal.resolutionNote ?? "—"}</dd>
            </div>
            <div>
              <dt>Resolved</dt>
              <dd>{formatDateTime(appeal.resolvedAt)}</dd>
            </div>
            <div>
              <dt>Linked case</dt>
              <dd>
                {appeal.caseId ? (
                  <Link href={`/admin/cases/${appeal.caseId}`} className="text-link">
                    Case #{shortId(appeal.caseId)}
                  </Link>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>
        </section>

        <section className="admin-panel" aria-labelledby="appeal-review-title">
          <h2 id="appeal-review-title">Review appeal</h2>
          {closed ? (
            <p className="field-hint">
              This appeal is closed and cannot be changed. Its resolution remains in the audit log.
            </p>
          ) : (
            <AppealReviewForm appealId={appeal.id} status={appeal.status} />
          )}
        </section>
      </div>
    </div>
  );
}

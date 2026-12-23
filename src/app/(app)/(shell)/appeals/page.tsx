import type { Metadata } from "next";
import Link from "next/link";
import { AppealSubmitForm } from "@/components/admin/AppealSubmitForm";
import { formatDateTime, truncateText } from "@/components/admin/format";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireOnboardedSession } from "@/lib/session";
import * as moderationService from "@/modules/moderation/service";
import { APPEAL_STATUS_LABELS } from "@/modules/moderation/policy";

export const metadata: Metadata = {
  title: "Appeals",
};

export default async function AppealsPage() {
  const session = await requireOnboardedSession();
  const [appeals, actions] = await Promise.all([
    moderationService.listOwnAppeals(session.userId),
    moderationService.listOwnModerationActions(session.userId),
  ]);

  return (
    <div className="page">
      <div className="community-head">
        <div>
          <h1>Appeals</h1>
          <p className="lead">
            Appeal a moderation action on your content or account and follow each decision. Read the{" "}
            <Link href="/reporting">reporting and appeals policy</Link> first.
          </p>
        </div>
      </div>

      <div className="detail-grid">
        <Card>
          <div className="detail-section">
            <h2>Submit an appeal</h2>
            <AppealSubmitForm
              actions={actions.map((action) => ({
                id: action.id,
                actionType: action.actionType,
                reason: action.reason,
                zoneName: action.zoneName,
                createdAt: action.createdAt,
                hasOpenAppeal: action.hasOpenAppeal,
              }))}
            />
          </div>
        </Card>

        <Card>
          <div className="detail-section">
            <h2>Your moderation actions</h2>
            {actions.length === 0 ? (
              <p className="muted">No moderation actions are recorded on your account.</p>
            ) : (
              <ul className="admin-action-list">
                {actions.map((action) => (
                  <li key={action.id} className="admin-action-item">
                    <div className="admin-action-head">
                      <strong>{action.actionType.replaceAll("_", " ")}</strong>
                      <span className="muted">{formatDateTime(action.createdAt)}</span>
                    </div>
                    <p>{truncateText(action.reason, 240)}</p>
                    {action.expiresAt ? (
                      <p className="field-hint">Expires {formatDateTime(action.expiresAt)}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <Card>
        <div className="detail-section">
          <h2>Appeal status</h2>
          {appeals.length === 0 ? (
            <p className="muted">You have not submitted an appeal yet.</p>
          ) : (
            <ul className="admin-action-list">
              {appeals.map((appeal) => (
                <li key={appeal.id} className="admin-action-item">
                  <div className="admin-action-head">
                    <strong>{appeal.actionType.replaceAll("_", " ")}</strong>
                    <Badge tone="lilac">{APPEAL_STATUS_LABELS[appeal.status]}</Badge>
                  </div>
                  <p className="field-hint">Submitted {formatDateTime(appeal.createdAt)}</p>
                  <p>{appeal.reason}</p>
                  {appeal.resolutionNote ? (
                    <p className="field-hint">Outcome: {appeal.resolutionNote}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}

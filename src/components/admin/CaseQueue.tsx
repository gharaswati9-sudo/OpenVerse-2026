import Link from "next/link";
import type { CaseQueueItem } from "@/modules/moderation/repository";
import {
  MODERATION_CASE_STATUS_LABELS,
  MODERATION_PRIORITY_LABELS,
  MODERATION_TARGET_LABELS,
  type ModerationCaseStatus,
  type ModerationPriority,
} from "@/modules/moderation/policy";
import { formatDateTime, shortId } from "@/components/admin/format";

function statusTone(status: ModerationCaseStatus): string {
  if (status === "open") return "tag-coral";
  if (status === "in_review") return "tag-sun";
  if (status === "resolved") return "tag-success";
  return "tag-ink";
}

function priorityTone(priority: ModerationPriority): string {
  if (priority === "urgent") return "tag-danger";
  if (priority === "high") return "tag-coral";
  if (priority === "normal") return "tag-lilac";
  return "tag-ink";
}

export function CaseQueue({ items }: { items: CaseQueueItem[] }) {
  if (items.length === 0) {
    return (
      <div className="state-box">
        <h3>No moderation cases match these filters</h3>
        <p>Try clearing filters or check a different status.</p>
      </div>
    );
  }
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th scope="col">Case & target</th>
            <th scope="col">Report</th>
            <th scope="col">Priority</th>
            <th scope="col">Status</th>
            <th scope="col">Actions</th>
            <th scope="col">Created</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <Link href={`/admin/cases/${item.id}`} className="text-link">
                  <strong>#{shortId(item.id)}</strong>
                </Link>
                <div className="field-hint">
                  {MODERATION_TARGET_LABELS[item.targetType]} · {shortId(item.targetId)}
                </div>
              </td>
              <td>
                {item.reportReason ? (
                  <>
                    <span>{item.reportReason.replaceAll("_", " ")}</span>
                    {item.reportTargetLabel ? (
                      <div className="field-hint">{item.reportTargetLabel}</div>
                    ) : null}
                  </>
                ) : (
                  <span className="muted">No linked report</span>
                )}
              </td>
              <td>
                <span className={`tag ${priorityTone(item.priority)}`}>
                  {MODERATION_PRIORITY_LABELS[item.priority]}
                </span>
              </td>
              <td>
                <span className={`tag ${statusTone(item.status)}`}>
                  {MODERATION_CASE_STATUS_LABELS[item.status]}
                </span>
              </td>
              <td>{item.actionCount}</td>
              <td>{formatDateTime(item.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

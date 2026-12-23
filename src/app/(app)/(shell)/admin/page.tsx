import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import {
  canModeratePlatform,
  MODERATION_ACTION_LABELS,
  MODERATION_TARGET_LABELS,
} from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";
import { formatDateTime, shortId, truncateText } from "@/components/admin/format";

export const metadata: Metadata = {
  title: "Admin overview",
};

export default async function AdminOverviewPage() {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const { counts, recentActions } = await moderationService.getAdminOverview(session.userId);

  const stats = [
    { label: "Open cases", value: counts.openCases },
    { label: "Urgent cases", value: counts.urgentCases },
    { label: "Open appeals", value: counts.openAppeals },
    { label: "Reports (24h)", value: counts.reportsLast24h },
    { label: "Actions (24h)", value: counts.actionsLast24h },
    { label: "Suspended accounts", value: counts.activeSuspensions },
    { label: "Discovery restrictions", value: counts.activeDiscoveryRestrictions },
    { label: "Members", value: counts.totalUsers },
    { label: "Active Zones", value: counts.totalZones },
  ];

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <p className="admin-eyebrow">Operations</p>
          <h1>Moderation overview</h1>
          <p className="lead">
            Live queue counts and recent privileged actions. Every action is recorded in the
            append-only audit log.
          </p>
        </div>
        <div className="row">
          <Link
            href="/admin/reports"
            className={cn(buttonVariants({ variant: "primary", size: "sm" }))}
          >
            Open report queue
          </Link>
          <Link
            href="/admin/appeals"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            Appeal queue
          </Link>
        </div>
      </div>

      <div className="admin-stat-grid">
        {stats.map((stat) => (
          <div key={stat.label} className="admin-stat">
            <span className="admin-stat-value">{stat.value}</span>
            <span className="admin-stat-label">{stat.label}</span>
          </div>
        ))}
      </div>

      <section className="admin-panel" aria-labelledby="recent-actions-title">
        <h2 id="recent-actions-title">Recent moderation actions</h2>
        {recentActions.length === 0 ? (
          <div className="state-box">
            <h3>No moderation actions recorded yet</h3>
            <p>New actions will appear here with actor, target and reason.</p>
          </div>
        ) : (
          <ul className="admin-action-list">
            {recentActions.map((action) => (
              <li key={action.id} className="admin-action-item">
                <div className="admin-action-head">
                  <strong>{MODERATION_ACTION_LABELS[action.actionType]}</strong>
                  <span className="muted">{formatDateTime(action.createdAt)}</span>
                </div>
                <p className="field-hint">
                  Actor:{" "}
                  {action.actorUsername
                    ? `@${action.actorUsername}`
                    : shortId(action.actorId ?? "system")}
                  {action.targetType && action.targetId
                    ? ` · Target: ${MODERATION_TARGET_LABELS[action.targetType as keyof typeof MODERATION_TARGET_LABELS] ?? action.targetType} ${shortId(action.targetId)}`
                    : ""}
                  {action.zoneId ? ` · Zone ${shortId(action.zoneId)}` : ""}
                </p>
                <p>{truncateText(action.reason, 240)}</p>
                {action.caseId ? (
                  <Link href={`/admin/cases/${action.caseId}`} className="text-link">
                    Open case #{shortId(action.caseId)}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

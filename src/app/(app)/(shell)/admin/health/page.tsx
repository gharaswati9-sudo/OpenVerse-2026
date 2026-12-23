import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDateTime } from "@/components/admin/format";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import { canModeratePlatform } from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "Service health",
};

export default async function AdminHealthPage() {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const health = await moderationService.getAdminHealth(session.userId);
  const stats = [
    { label: "Open cases", value: health.counts.openCases },
    { label: "Urgent cases", value: health.counts.urgentCases },
    { label: "Open appeals", value: health.counts.openAppeals },
    { label: "Active suspensions", value: health.counts.activeSuspensions },
    { label: "Discovery restrictions", value: health.counts.activeDiscoveryRestrictions },
    { label: "Reports (24h)", value: health.counts.reportsLast24h },
    { label: "Moderation actions (24h)", value: health.counts.actionsLast24h },
    { label: "Total members", value: health.counts.totalUsers },
    { label: "Active Zones", value: health.counts.totalZones },
  ];

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <p className="admin-eyebrow">Service health</p>
          <h1>Health and abuse signals</h1>
          <p className="lead">
            Database reachability, outbox backlog, rate-limit activity and configured integrations.
            Checked {formatDateTime(health.checkedAt)}.
          </p>
        </div>
        <Link href="/admin/health" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
          Refresh
        </Link>
      </div>

      <div className="admin-detail-grid">
        <section className="admin-panel" aria-labelledby="health-database-title">
          <h2 id="health-database-title">Database</h2>
          <p>
            Status:{" "}
            <Badge tone={health.database.ok ? "success" : "danger"}>
              {health.database.ok ? "Reachable" : "Unavailable"}
            </Badge>
          </p>
          <p className="field-hint">
            Latency: {health.database.latencyMs !== null ? `${health.database.latencyMs} ms` : "—"}
          </p>
        </section>

        <section className="admin-panel" aria-labelledby="health-env-title">
          <h2 id="health-env-title">Integrations</h2>
          <ul className="admin-env-list">
            {Object.entries(health.env).map(([key, value]) => (
              <li key={key}>
                <span>{key}</span>
                <Badge tone={value ? "success" : "ink"}>{value ? "Configured" : "Off"}</Badge>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="admin-detail-grid">
        <section className="admin-panel" aria-labelledby="health-outbox-title">
          <h2 id="health-outbox-title">Outbox backlog</h2>
          <ul className="admin-env-list">
            {Object.entries(health.outbox).map(([key, value]) => (
              <li key={key}>
                <span>{key}</span>
                <strong>{value}</strong>
              </li>
            ))}
          </ul>
        </section>

        <section className="admin-panel" aria-labelledby="health-rate-title">
          <h2 id="health-rate-title">Rate-limit activity (24h)</h2>
          <p className="field-hint">
            Total recorded {health.rateLimits.total} · Last 24h {health.rateLimits.last24h}
          </p>
          {health.rateLimits.byPolicyLast24h.length === 0 ? (
            <p className="muted">No rate-limit events in the last 24 hours.</p>
          ) : (
            <ul className="admin-env-list">
              {health.rateLimits.byPolicyLast24h.map((item) => (
                <li key={item.policyKey}>
                  <span>{item.policyKey}</span>
                  <strong>{item.count}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="admin-panel" aria-labelledby="health-counts-title">
        <h2 id="health-counts-title">Queues and safety counts</h2>
        <div className="admin-stat-grid">
          {stats.map((stat) => (
            <div key={stat.label} className="admin-stat">
              <span className="admin-stat-value">{stat.value}</span>
              <span className="admin-stat-label">{stat.label}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

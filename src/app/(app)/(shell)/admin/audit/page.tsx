import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminNextLink } from "@/components/admin/AdminNextLink";
import { cursorHref, firstParam, formatDateTime, truncateText } from "@/components/admin/format";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import { canModeratePlatform } from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "Audit log",
};

interface AuditPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminAuditPage({ searchParams }: AuditPageProps) {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const sp = await searchParams;
  const entityType = firstParam(sp.entityType);
  const action = firstParam(sp.action);
  const actor = firstParam(sp.actor);
  const cursor = firstParam(sp.cursor);
  const result = await moderationService.listAuditLogs(session.userId, {
    entityType,
    action,
    actor,
    cursor,
    limit: "50",
  });

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <p className="admin-eyebrow">Accountability</p>
          <h1>Audit log</h1>
          <p className="lead">
            Append-only record of privileged actions with actor, target, reason and timestamp.
          </p>
        </div>
      </div>
      <form className="admin-filter-bar" method="GET" action="/admin/audit">
        <div className="field">
          <Label htmlFor="audit-entity">Entity type</Label>
          <Input
            id="audit-entity"
            name="entityType"
            defaultValue={entityType ?? ""}
            placeholder="moderation_action"
          />
        </div>
        <div className="field">
          <Label htmlFor="audit-action">Action contains</Label>
          <Input
            id="audit-action"
            name="action"
            defaultValue={action ?? ""}
            placeholder="moderation."
          />
        </div>
        <div className="field">
          <Label htmlFor="audit-actor">Actor</Label>
          <Input
            id="audit-actor"
            name="actor"
            defaultValue={actor ?? ""}
            placeholder="Username or user ID"
          />
        </div>
        <div className="admin-filter-submit">
          <Button type="submit" variant="primary" size="sm">
            Filter audit
          </Button>
        </div>
      </form>

      <div className="admin-panel">
        {result.items.length === 0 ? (
          <div className="state-box">
            <h3>No audit entries found</h3>
            <p>Try broadening the filters.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Action</th>
                  <th scope="col">Entity</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((entry) => (
                  <tr key={entry.id}>
                    <td>{formatDateTime(entry.createdAt)}</td>
                    <td>
                      {entry.actorUsername
                        ? `@${entry.actorUsername}`
                        : (entry.actorDisplayName ?? entry.actorUserId ?? "system")}
                    </td>
                    <td>{entry.action}</td>
                    <td>
                      {entry.entityType}
                      {entry.entityId ? ` · ${entry.entityId.slice(0, 12)}` : ""}
                    </td>
                    <td>{truncateText(JSON.stringify(entry.metadata), 220)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <AdminNextLink
          href={cursorHref("/admin/audit", { entityType, action, actor }, result.nextCursor ?? "")}
          nextCursor={result.nextCursor}
        />
      </div>
    </div>
  );
}

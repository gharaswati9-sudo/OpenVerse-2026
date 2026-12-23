import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminNextLink } from "@/components/admin/AdminNextLink";
import { CaseQueue } from "@/components/admin/CaseQueue";
import { CaseFilters } from "@/components/admin/CaseFilters";
import { cursorHref, firstParam } from "@/components/admin/format";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import { canModeratePlatform } from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "Report queue",
};

interface ReportsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminReportsPage({ searchParams }: ReportsPageProps) {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const sp = await searchParams;
  const rawStatus = firstParam(sp.status);
  const effectiveStatus = rawStatus === undefined ? "open" : rawStatus;
  const status = effectiveStatus || undefined;
  const priority = firstParam(sp.priority);
  const targetType = firstParam(sp.targetType);
  const q = firstParam(sp.q);
  const cursor = firstParam(sp.cursor);
  const result = await moderationService.listCases(session.userId, {
    status,
    priority,
    targetType,
    q,
    cursor,
    limit: "25",
  });

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <p className="admin-eyebrow">Moderation</p>
          <h1>Report queue</h1>
          <p className="lead">
            Triage reports by priority. Urgent safety reports are prioritised automatically;
            reporter identities stay private.
          </p>
        </div>
      </div>
      <CaseFilters
        actionPath="/admin/reports"
        status={effectiveStatus}
        priority={priority}
        targetType={targetType}
        q={q}
        defaultStatus="open"
      />
      <div className="admin-panel">
        <CaseQueue items={result.items} />
        <AdminNextLink
          href={cursorHref(
            "/admin/reports",
            { status: effectiveStatus, priority, targetType, q },
            result.nextCursor ?? "",
          )}
          nextCursor={result.nextCursor}
        />
      </div>
      <p className="admin-hint">
        Need every case? <Link href="/admin/cases">Open the full case list</Link>.
      </p>
    </div>
  );
}

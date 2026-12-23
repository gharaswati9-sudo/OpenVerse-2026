import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminNextLink } from "@/components/admin/AdminNextLink";
import { CaseFilters } from "@/components/admin/CaseFilters";
import { CaseQueue } from "@/components/admin/CaseQueue";
import { cursorHref, firstParam } from "@/components/admin/format";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import { canModeratePlatform } from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "Moderation cases",
};

interface CasesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminCasesPage({ searchParams }: CasesPageProps) {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const sp = await searchParams;
  const status = firstParam(sp.status);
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
          <h1>Cases</h1>
          <p className="lead">
            Every report-backed case and its status, priority and action history.
          </p>
        </div>
      </div>
      <CaseFilters
        actionPath="/admin/cases"
        status={status}
        priority={priority}
        targetType={targetType}
        q={q}
      />
      <div className="admin-panel">
        <CaseQueue items={result.items} />
        <AdminNextLink
          href={cursorHref(
            "/admin/cases",
            { status, priority, targetType, q },
            result.nextCursor ?? "",
          )}
          nextCursor={result.nextCursor}
        />
      </div>
    </div>
  );
}

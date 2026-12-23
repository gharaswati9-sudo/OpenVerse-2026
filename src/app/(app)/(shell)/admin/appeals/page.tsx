import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminNextLink } from "@/components/admin/AdminNextLink";
import { cursorHref, firstParam, formatDateTime, shortId } from "@/components/admin/format";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import {
  APPEAL_STATUSES,
  APPEAL_STATUS_LABELS,
  canModeratePlatform,
  MODERATION_ACTION_LABELS,
} from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "Appeal queue",
};

interface AppealsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminAppealsPage({ searchParams }: AppealsPageProps) {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const sp = await searchParams;
  const status = firstParam(sp.status);
  const q = firstParam(sp.q);
  const cursor = firstParam(sp.cursor);
  const result = await moderationService.listAppeals(session.userId, {
    status,
    q,
    cursor,
    limit: "25",
  });

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <p className="admin-eyebrow">Mediation</p>
          <h1>Appeals</h1>
          <p className="lead">
            Review member appeals against moderation actions. Reviewers cannot decide their own
            appeal; closed appeals are immutable.
          </p>
        </div>
      </div>
      <form className="admin-filter-bar" method="GET" action="/admin/appeals">
        <div className="field">
          <Label htmlFor="appeal-filter-q">Search</Label>
          <Input
            id="appeal-filter-q"
            name="q"
            type="search"
            defaultValue={q ?? ""}
            placeholder="Username, appeal reason or ID"
          />
        </div>
        <div className="field">
          <Label htmlFor="appeal-filter-status">Status</Label>
          <Select id="appeal-filter-status" name="status" defaultValue={status ?? ""}>
            <option value="">All statuses</option>
            {APPEAL_STATUSES.map((item) => (
              <option key={item} value={item}>
                {APPEAL_STATUS_LABELS[item]}
              </option>
            ))}
          </Select>
        </div>
        <div className="admin-filter-submit">
          <Button type="submit" variant="primary" size="sm">
            Apply filters
          </Button>
        </div>
      </form>

      <div className="admin-panel">
        {result.items.length === 0 ? (
          <div className="state-box">
            <h3>No appeals match these filters</h3>
            <p>Try a different status or clear the search.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Appeal</th>
                  <th scope="col">Member</th>
                  <th scope="col">Action</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((appeal) => (
                  <tr key={appeal.id}>
                    <td>
                      <Link href={`/admin/appeals/${appeal.id}`} className="text-link">
                        <strong>#{shortId(appeal.id)}</strong>
                      </Link>
                      <div className="field-hint">{appeal.reason}</div>
                    </td>
                    <td>
                      {appeal.displayName ?? "Member"}
                      {appeal.username ? (
                        <div className="field-hint">@{appeal.username}</div>
                      ) : null}
                    </td>
                    <td>
                      {MODERATION_ACTION_LABELS[appeal.actionType]}
                      <div className="field-hint">{appeal.actionReason}</div>
                    </td>
                    <td>
                      <span className="tag tag-lilac">{APPEAL_STATUS_LABELS[appeal.status]}</span>
                    </td>
                    <td>{formatDateTime(appeal.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <AdminNextLink
          href={cursorHref("/admin/appeals", { status, q }, result.nextCursor ?? "")}
          nextCursor={result.nextCursor}
        />
      </div>
    </div>
  );
}

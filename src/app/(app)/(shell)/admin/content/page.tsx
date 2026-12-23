import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { AdminNextLink } from "@/components/admin/AdminNextLink";
import { cursorHref, firstParam, formatDateTime, shortId } from "@/components/admin/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import { canModeratePlatform } from "@/modules/moderation/policy";
import { ADMIN_CONTENT_TYPES, type AdminContentType } from "@/modules/moderation/schema";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "Content lookup",
};

interface ContentPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function validType(value: string | undefined): AdminContentType | undefined {
  return value && (ADMIN_CONTENT_TYPES as readonly string[]).includes(value)
    ? (value as AdminContentType)
    : undefined;
}

export default async function AdminContentPage({ searchParams }: ContentPageProps) {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const sp = await searchParams;
  const type = validType(firstParam(sp.type));
  const q = firstParam(sp.q);
  const cursor = firstParam(sp.cursor);
  const result = await moderationService.listAdminContent(session.userId, {
    type,
    q,
    cursor,
    limit: "20",
  });

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <p className="admin-eyebrow">Lookup</p>
          <h1>Content</h1>
          <p className="lead">
            Find posts, comments, quests, submissions, activities, problems and game events by
            title, body or author. Hiding or removing records an appealable action.
          </p>
        </div>
      </div>
      <form className="admin-filter-bar" method="GET" action="/admin/content">
        <div className="field">
          <Label htmlFor="admin-content-q">Search</Label>
          <Input
            id="admin-content-q"
            name="q"
            type="search"
            defaultValue={q ?? ""}
            placeholder="Title, body, author or Zone"
          />
        </div>
        <div className="field">
          <Label htmlFor="admin-content-type">Content type</Label>
          <Select id="admin-content-type" name="type" defaultValue={type ?? ""}>
            <option value="">All types</option>
            {ADMIN_CONTENT_TYPES.map((item) => (
              <option key={item} value={item}>
                {item.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
        </div>
        <div className="admin-filter-submit">
          <Button type="submit" variant="primary" size="sm">
            Search content
          </Button>
        </div>
      </form>

      <div className="admin-card-list">
        {result.items.length === 0 ? (
          <div className="state-box">
            <h3>No content found</h3>
            <p>Try a different content type or search term.</p>
          </div>
        ) : (
          result.items.map((item) => (
            <section key={`${item.type}-${item.id}`} className="admin-panel">
              <div className="admin-card-head">
                <div>
                  <h2>{item.title}</h2>
                  <p className="field-hint">
                    {item.type} · ID {shortId(item.id)} ·{" "}
                    {item.authorUsername ? `@${item.authorUsername}` : "unknown author"}
                    {item.zoneName ? ` · ${item.zoneName}` : ""} · {formatDateTime(item.createdAt)}
                  </p>
                </div>
                <div className="zone-tags">
                  <Badge tone="lilac">{item.status ?? "unknown status"}</Badge>
                </div>
              </div>
              {item.snippet ? <p>{item.snippet}</p> : null}
              <AdminActionForm
                actions={["hide_content", "remove_content", "warn"]}
                targetType={item.type}
                targetId={item.id}
                targetUserId={item.authorId}
                defaultZoneId={item.zoneId}
                compact
                title="Moderate content"
              />
            </section>
          ))
        )}
      </div>
      <AdminNextLink
        href={cursorHref("/admin/content", { type, q }, result.nextCursor ?? "")}
        nextCursor={result.nextCursor}
      />
    </div>
  );
}

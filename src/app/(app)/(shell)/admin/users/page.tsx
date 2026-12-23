import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { AdminNextLink } from "@/components/admin/AdminNextLink";
import { cursorHref, firstParam, formatDateTime, shortId } from "@/components/admin/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { PLATFORM_ROLES } from "@/lib/permissions";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import { canModeratePlatform } from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "User lookup",
};

interface UsersPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminUsersPage({ searchParams }: UsersPageProps) {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!canModeratePlatform(role)) redirect("/admin/zone");
  const sp = await searchParams;
  const q = firstParam(sp.q);
  const roleFilter = firstParam(sp.role);
  const cursor = firstParam(sp.cursor);
  const result = await moderationService.listAdminUsers(session.userId, {
    q,
    role: roleFilter,
    cursor,
    limit: "20",
  });

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <p className="admin-eyebrow">Lookup</p>
          <h1>Users</h1>
          <p className="lead">
            Find members by username, display name or ID. Account and discovery restrictions are
            shown with expiry times.
          </p>
        </div>
      </div>
      <form className="admin-filter-bar" method="GET" action="/admin/users">
        <div className="field">
          <Label htmlFor="admin-user-q">Search</Label>
          <Input
            id="admin-user-q"
            name="q"
            type="search"
            defaultValue={q ?? ""}
            placeholder="Username, name, email or user ID"
          />
        </div>
        <div className="field">
          <Label htmlFor="admin-user-role">Platform role</Label>
          <Select id="admin-user-role" name="role" defaultValue={roleFilter ?? ""}>
            <option value="">Any role</option>
            {PLATFORM_ROLES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>
        <div className="admin-filter-submit">
          <Button type="submit" variant="primary" size="sm">
            Search users
          </Button>
        </div>
      </form>

      <div className="admin-card-list">
        {result.items.length === 0 ? (
          <div className="state-box">
            <h3>No users found</h3>
            <p>Try a different search term or clear the role filter.</p>
          </div>
        ) : (
          result.items.map((user) => (
            <section key={user.id} className="admin-panel admin-user-card">
              <div className="admin-card-head">
                <div>
                  <h2>{user.displayName ?? user.username ?? "Member"}</h2>
                  <p className="field-hint">
                    {user.username ? `@${user.username}` : "No username"} · ID {user.id}
                    {user.email ? ` · ${user.email}` : ""}
                  </p>
                </div>
                <div className="zone-tags">
                  <Badge
                    tone={
                      user.platformRole === "admin"
                        ? "danger"
                        : user.platformRole === "moderator"
                          ? "coral"
                          : "ink"
                    }
                  >
                    {user.platformRole}
                  </Badge>
                  {user.suspendedUntil && new Date(user.suspendedUntil) > new Date() ? (
                    <Badge tone="danger">
                      Suspended until {formatDateTime(user.suspendedUntil)}
                    </Badge>
                  ) : null}
                  {user.discoveryRestrictedUntil &&
                  new Date(user.discoveryRestrictedUntil) > new Date() ? (
                    <Badge tone="sun">
                      Discovery restricted until {formatDateTime(user.discoveryRestrictedUntil)}
                    </Badge>
                  ) : null}
                  {user.deletedAt ? <Badge tone="ink">Deleted</Badge> : null}
                </div>
              </div>
              <p className="field-hint">
                Joined {formatDateTime(user.createdAt)} · Onboarded{" "}
                {user.onboardedAt ? formatDateTime(user.onboardedAt) : "not yet"} · Warnings{" "}
                {user.warningCount} · Actions {user.actionCount} · Short ID {shortId(user.id)}
              </p>
              <AdminActionForm
                actions={[
                  "warn",
                  "suspend_account",
                  "restrict_discovery",
                  "restrict_zone",
                  "remove_member",
                ]}
                targetType="user"
                targetId={user.id}
                targetUserId={user.id}
                compact
                title={`Moderate ${user.username ? `@${user.username}` : "member"}`}
              />
            </section>
          ))
        )}
      </div>
      <AdminNextLink
        href={cursorHref("/admin/users", { q, role: roleFilter }, result.nextCursor ?? "")}
        nextCursor={result.nextCursor}
      />
    </div>
  );
}

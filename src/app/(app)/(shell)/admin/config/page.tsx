import type { Metadata } from "next";
import { AdminConfigManager } from "@/components/admin/AdminConfigManager";
import { DeniedState } from "@/components/states/DeniedState";
import { requireOnboardedSession } from "@/lib/session";
import { loadPlatformRole } from "@/modules/moderation/admin-guard";
import { isAdminRole } from "@/modules/moderation/policy";
import * as moderationService from "@/modules/moderation/service";

export const metadata: Metadata = {
  title: "Admin configuration",
};

export default async function AdminConfigPage() {
  const session = await requireOnboardedSession();
  const role = await loadPlatformRole(session.userId);
  if (!isAdminRole(role)) {
    return (
      <div className="admin-page">
        <DeniedState
          title="Admin access required"
          description="Only platform admins can change categories, badges, quest templates, feature flags or global announcements."
          action={{ href: "/admin", label: "Back to overview" }}
        />
      </div>
    );
  }
  const initial = await moderationService.getAdminConfig(session.userId);
  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <p className="admin-eyebrow">Platform controls</p>
          <h1>Configuration</h1>
          <p className="lead">
            Curate categories, version badge definitions, maintain quest templates, toggle feature
            flags and publish time-boxed global announcement banners. Every change is audited.
          </p>
        </div>
      </div>
      <AdminConfigManager initial={initial} />
    </div>
  );
}

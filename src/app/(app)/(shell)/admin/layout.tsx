import { DeniedState } from "@/components/states/DeniedState";
import { AdminNav } from "@/components/admin/AdminNav";
import { requireOnboardedSession } from "@/lib/session";
import { canModeratePlatform } from "@/modules/moderation/policy";
import { checkPageAccess } from "@/modules/moderation/admin-guard";
import { canModerateAnyZone } from "@/modules/moderation/repository";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireOnboardedSession();
  const access = await checkPageAccess(session.userId, "moderator");
  const zoneModerator = access.allowed || (await canModerateAnyZone(session.userId));
  if (!zoneModerator || (!access.allowed && !canModeratePlatform(access.role))) {
    if (!zoneModerator) {
      return (
        <div className="admin-layout">
          <DeniedState
            title="Moderator access required"
            description="This area is limited to platform moderators/admins and Zone moderators acting within their Zone."
            action={{ href: "/home", label: "Back to home" }}
          />
        </div>
      );
    }
  }

  return (
    <div className="admin-layout">
      <AdminNav platform={access.allowed} canAdmin={access.role === "admin"} />
      <div className="admin-content">{children}</div>
    </div>
  );
}

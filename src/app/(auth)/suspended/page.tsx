import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutAction } from "@/app/actions/auth-actions";
import { AppealSubmitForm } from "@/components/admin/AppealSubmitForm";
import { Button } from "@/components/ui/button";
import { getAccountStanding, isActivelySuspended } from "@/lib/account-status";
import { getAppSession } from "@/lib/session";
import * as moderationService from "@/modules/moderation/service";
import { APPEAL_STATUS_LABELS } from "@/modules/moderation/policy";

export const metadata: Metadata = {
  title: "Account suspended",
};

export default async function SuspendedPage() {
  const session = await getAppSession();
  if (!session) redirect("/signin");
  const standing = await getAccountStanding(session.userId);
  if (!isActivelySuspended(standing)) redirect("/home");
  const [actions, appeals] = await Promise.all([
    moderationService.listOwnModerationActions(session.userId),
    moderationService.listOwnAppeals(session.userId),
  ]);

  return (
    <main id="main-content" className="auth-page">
      <div className="auth-wrap">
        <div className="auth-card">
          <h1>Your account is suspended</h1>
          <p className="lead">
            Access is paused until{" "}
            <strong>{standing.suspendedUntil?.toLocaleString() ?? "further notice"}</strong>. If you
            believe this is a mistake, submit an appeal below or contact the Zonbify team.
          </p>
          <div className="stack">
            <AppealSubmitForm
              actions={actions.map((action) => ({
                id: action.id,
                actionType: action.actionType,
                reason: action.reason,
                zoneName: action.zoneName,
                createdAt: action.createdAt,
                hasOpenAppeal: action.hasOpenAppeal,
              }))}
            />
            {appeals.length > 0 ? (
              <ul className="admin-action-list" aria-label="Your appeals">
                {appeals.map((appeal) => (
                  <li key={appeal.id} className="admin-action-item">
                    <strong>{appeal.actionType.replaceAll("_", " ")}</strong>{" "}
                    <span>{APPEAL_STATUS_LABELS[appeal.status]}</span>
                    {appeal.resolutionNote ? <p>{appeal.resolutionNote}</p> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            <form action={signOutAction}>
              <Button type="submit" variant="default" block>
                Sign out
              </Button>
            </form>
            <Link href="/contact" className="link-plain">
              Contact and grievance route
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import { ZoneActionForm } from "@/components/admin/ZoneActionForm";
import { SafetyNotice } from "@/components/safety/SafetyNotice";
import { requireOnboardedSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Zone moderation",
};

export default async function AdminZonePage() {
  await requireOnboardedSession();
  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <p className="admin-eyebrow">Zone-scoped moderation</p>
          <h1>Zone actions</h1>
          <p className="lead">
            Zone owners, leaders and moderators can hide or remove content, warn members, remove
            members and temporarily restrict Zone participation inside their own Zone only. The
            server verifies your Zone role and target scope on every action.
          </p>
        </div>
      </div>
      <section className="admin-panel" aria-labelledby="zone-action-title">
        <h2 id="zone-action-title">Record a Zone-scoped action</h2>
        <ZoneActionForm />
      </section>
      <SafetyNotice />
    </div>
  );
}

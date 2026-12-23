import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/rights/LegalPage";

export const metadata: Metadata = {
  title: "Retention Policy",
  description: "What account deletion removes, anonymizes and retains in the Zonbify pilot.",
};

export default function RetentionPage() {
  return (
    <LegalPage
      current="/retention"
      title="Retention policy"
      summary="What account deletion removes, what stays attached to an anonymized account, and what we must retain."
    >
      <section>
        <h2>Deletion workflow</h2>
        <p>
          Account deletion is a two-step process. You request deletion from{" "}
          <Link href="/settings">Settings</Link>, receive a one-time confirmation token, and confirm
          the request. Deletion is then scheduled after a <strong>7-day cooling period</strong>. You
          can cancel before processing starts. Once processing begins, the request cannot be
          cancelled.
        </p>
      </section>

      <section>
        <h2>Removed during deletion</h2>
        <ul>
          <li>
            Profile identifiers and contact fields: name, email, avatar, username, display name,
            bio, city label and links.
          </li>
          <li>Linked sign-in accounts and active sessions.</li>
          <li>Interests, skills and profile privacy settings.</li>
          <li>Coarse location preferences, saved places and discovery settings.</li>
          <li>Notifications and notification preferences.</li>
          <li>Blocks, mutes and pending Zone join requests.</li>
          <li>Game sessions, game scores and portfolio items.</li>
          <li>Zone memberships, except for Zones you own.</li>
          <li>Active email delivery records are redacted.</li>
        </ul>
      </section>

      <section>
        <h2>Anonymized and retained community content</h2>
        <p>
          The remaining account record is a tombstone with an internal identifier, role and legal
          timestamps. Community content you authored, such as Zones, posts, comments, problems,
          quests, submissions and votes, may remain attached to that anonymized account so that
          discussions and quest histories do not break for other members. XP and badge history may
          also be retained in anonymized form.
        </p>
        <p>
          Owned upload records are marked deleted and removed from active display; storage cleanup
          is handled separately. If you believe specific content should not remain, contact us and
          we will review it under the <Link href="/reporting">Reporting policy</Link>.
        </p>
      </section>

      <section>
        <h2>Retained for safety and legal reasons</h2>
        <ul>
          <li>Safety reports, moderation cases, moderation actions and appeals.</li>
          <li>Append-only audit logs, including rights-request processing records.</li>
          <li>Data request history, to evidence how export and deletion requests were handled.</li>
          <li>Legal holds and records needed to establish, exercise or defend legal claims.</li>
        </ul>
        <p>
          These records are kept only as long as needed for safety, dispute resolution, legal
          compliance and audit integrity. They are not used for active product features.
        </p>
      </section>

      <section>
        <h2>Exports and backups</h2>
        <p>
          A data export is generated on request and stored as the result of that request so you can
          download it again from Settings. Exports are limited to 3 per day and up to 5,000 rows per
          section; very large histories may be truncated and marked in the file.
        </p>
        <p>
          Encrypted backups may retain deleted data for a limited backup cycle before expiring or
          being overwritten. Backups are used for disaster recovery and security, not for normal
          operations.
        </p>
      </section>
    </LegalPage>
  );
}

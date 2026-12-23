import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/rights/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Notice",
  description: "What data Zonbify collects, how it is used, and the rights you can exercise.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      current="/privacy"
      title="Privacy notice"
      summary="What we collect, why we use it, how location and discovery work, who we share it with, and the controls you have."
    >
      <section className="legal-callout">
        <h2>Pilot and legal review notice</h2>
        <p>
          Zonbify is an <strong>18+ pilot</strong> and is not directed to children. This notice is a
          pilot draft prepared to be reviewed against India&apos;s Digital Personal Data Protection
          Act, 2023 (DPDP Act) and applicable rules. It is not legal advice. Before public launch,
          the owner will confirm final notice wording, lawful basis and the named grievance or
          data-protection contact.
        </p>
      </section>

      <section>
        <h2>Data we collect</h2>
        <ul>
          <li>
            <strong>Account and sign-in:</strong> Google account identifiers, email address, name
            and avatar when you sign in.
          </li>
          <li>
            <strong>Profile:</strong> username, display name, bio, city label, interests, skills and
            per-field privacy choices.
          </li>
          <li>
            <strong>Location and discovery:</strong> coarse area information you choose to share
            when discovery or the optional people layer is enabled, plus saved places.
          </li>
          <li>
            <strong>Activity and content:</strong> Zones, memberships, posts, comments, problems,
            quests, submissions, evidence, votes, XP, badges, portfolio items, game sessions and
            scores, and notifications.
          </li>
          <li>
            <strong>Safety:</strong> reports, blocks, mutes, moderation actions and appeals.
          </li>
          <li>
            <strong>Rights requests:</strong> export and deletion requests, confirmation metadata,
            and audit records.
          </li>
          <li>
            <strong>Technical and security data:</strong> session cookies, request logs, rate-limit
            counters and security audit entries.
          </li>
        </ul>
      </section>

      <section>
        <h2>How we use data</h2>
        <p>
          We use data to provide accounts, profiles, Zones, quests, discovery, notifications, XP and
          portfolio features; to keep the platform safe and moderate abuse; to handle data rights
          requests; to send service emails such as export or deletion updates; and to maintain
          security and audit records. We do not sell personal data or use it for advertising.
        </p>
      </section>

      <section>
        <h2>Location and discovery</h2>
        <p>
          Exact user location is never shown publicly, there are no live user maps, and we do not
          run background location tracking. Discovery uses opt-in coarse area information to power
          approximate results. The optional people layer is off unless you enable it. You can turn
          discovery off and clear your coarse location and saved places at any time from{" "}
          <Link href="/settings">Settings</Link>.
        </p>
      </section>

      <section>
        <h2>Sharing and processors</h2>
        <p>
          We share content according to your privacy settings. Moderators see reports and relevant
          safety records to review them. We use service providers for hosting and database services,
          authentication, image storage, email delivery and error diagnostics; they process data on
          our instructions. We may disclose data if required by law or to protect someone&apos;s
          safety.
        </p>
        <p>
          We do not expose another member&apos;s private data in your data export, and reporter
          identities are kept private in line with the{" "}
          <Link href="/reporting">Reporting policy</Link>.
        </p>
      </section>

      <section>
        <h2>Retention</h2>
        <p>
          We keep data while your account is active or as needed to provide the service and meet
          safety and legal obligations. Account deletion uses a two-step confirmation and a 7-day
          cooling period before processing. See the <Link href="/retention">Retention policy</Link>{" "}
          for what is removed, anonymized and retained.
        </p>
      </section>

      <section>
        <h2>Your rights and choices</h2>
        <ul>
          <li>
            <strong>Access and portability:</strong> download a JSON export of your data from{" "}
            <Link href="/settings">Settings</Link>.
          </li>
          <li>
            <strong>Correction:</strong> update your profile and privacy fields in the app.
          </li>
          <li>
            <strong>Deletion:</strong> request account deletion in Settings, confirm it with the
            one-time token, and cancel before processing starts if you change your mind.
          </li>
          <li>
            <strong>Withdraw location consent:</strong> use the location reset control in Settings.
          </li>
          <li>
            <strong>Grievance:</strong> contact us using the details on the{" "}
            <Link href="/contact">Contact page</Link>.
          </li>
        </ul>
        <p>
          We may need to verify that a request comes from the account owner. We aim to respond
          within 30 days, subject to verification and any legal requirements.
        </p>
      </section>

      <section>
        <h2>Cookies</h2>
        <p>
          We use essential cookies for sign-in and security and a preference cookie to remember your
          navigation layout. We do not use advertising cookies.
        </p>
      </section>
    </LegalPage>
  );
}

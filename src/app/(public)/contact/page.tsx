import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/rights/LegalPage";

export const metadata: Metadata = {
  title: "Contact and Grievances",
  description: "How to reach the Zonbify pilot team about support, privacy or safety concerns.",
};

export default function ContactPage() {
  return (
    <LegalPage
      current="/contact"
      title="Contact and grievances"
      summary="How to reach the Zonbify pilot team, exercise your data rights, or raise a safety or privacy concern."
    >
      <section>
        <h2>Contact us</h2>
        <p>
          Email: <a href="mailto:contact@zonbify.app">contact@zonbify.app</a>
        </p>
        <p>
          The pilot uses this shared contact address. The named grievance or data-protection
          contact, postal details and any formal escalation process will be confirmed before public
          launch.
        </p>
      </section>

      <section>
        <h2>What to include</h2>
        <ul>
          <li>Your Zonbify username and the email or Google account you sign in with.</li>
          <li>A clear description of the issue, with links or timestamps where relevant.</li>
          <li>Whether it is a safety, privacy, moderation or account concern.</li>
          <li>Do not send your password, verification codes or full payment details.</li>
        </ul>
      </section>

      <section>
        <h2>Rights requests</h2>
        <p>
          You can export your data, request deletion, cancel a pending deletion and reset location
          discovery from <Link href="/settings">Settings</Link>. If you cannot sign in or the
          controls do not work, email us and we will help verify your request. See the{" "}
          <Link href="/privacy">Privacy notice</Link> and{" "}
          <Link href="/retention">Retention policy</Link> for details.
        </p>
      </section>

      <section>
        <h2>Safety reports and appeals</h2>
        <p>
          Report content or behaviour using the in-app reports where available, or email us with the
          subject &ldquo;Safety report&rdquo;. For moderation appeals, use the subject
          &ldquo;Appeal&rdquo;. See the <Link href="/reporting">Reporting and appeals policy</Link>.
        </p>
      </section>

      <section className="legal-callout legal-callout-danger">
        <h2>Emergencies</h2>
        <p>
          Zonbify is not an emergency service; contact local emergency services for immediate
          danger. Do not use email for an emergency.
        </p>
      </section>
    </LegalPage>
  );
}

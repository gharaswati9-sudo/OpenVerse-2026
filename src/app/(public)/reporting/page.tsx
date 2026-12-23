import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/rights/LegalPage";

export const metadata: Metadata = {
  title: "Reporting and Appeals",
  description: "How to report content or behaviour, how reporter privacy works, and how to appeal.",
};

export default function ReportingPage() {
  return (
    <LegalPage
      current="/reporting"
      title="Reporting and appeals"
      summary="How to report content or behaviour, what happens next, how we protect reporter privacy, and how to appeal."
    >
      <section>
        <h2>What to report</h2>
        <ul>
          <li>Harassment, threats, stalking, doxxing or hateful content.</li>
          <li>Sexual or violent content, exploitation, or content involving minors.</li>
          <li>Unsafe quests, dangerous dares or encouragement of illegal activity.</li>
          <li>Spam, scams, impersonation or manipulated votes and evidence.</li>
          <li>Sharing someone&apos;s exact location or private information without consent.</li>
        </ul>
      </section>

      <section>
        <h2>How to report</h2>
        <p>
          Use the report control on the relevant content, profile or Zone if it is available. If you
          cannot find it, email <a href="mailto:contact@zonbify.app">contact@zonbify.app</a> with
          the username, link or description, what happened, and when. Do not send passwords or
          verification codes. For immediate danger, contact local emergency services.
        </p>
      </section>

      <section>
        <h2>Reporter privacy</h2>
        <p>
          We keep your identity confidential from the reported member and limit access to moderators
          who need it to review the report. We do not reveal reporter details unless required by law
          or necessary to address an immediate safety risk. Retaliation against someone who reports
          in good faith is a serious violation.
        </p>
        <p>
          Reports are for genuine safety or rule concerns. Repeated false or abusive reports may be
          treated as misuse, but we will not penalise a good-faith report simply because we do not
          take action.
        </p>
      </section>

      <section>
        <h2>What happens next</h2>
        <p>
          Moderators review reports and may look at the content, related accounts, safety records
          and audit logs. Depending on the findings, we may take no action, hide or remove content,
          add a warning, restrict features, suspend or delete an account, or preserve records for
          safety and legal reasons. We may contact you for more information where needed. We aim to
          review safety reports promptly, but timing depends on volume and complexity.
        </p>
      </section>

      <section id="appeals">
        <h2>Appeals</h2>
        <p>
          If we took action on your content or account, you can appeal by replying to our decision
          email or writing to <a href="mailto:contact@zonbify.app">contact@zonbify.app</a> with the
          subject &ldquo;Appeal&rdquo;, your username and a short explanation. Include any context
          we may have missed. Where possible, a moderator who was not the original decision-maker
          will review the appeal. We will confirm the outcome and the reason in writing. Immediate
          safety restrictions may stay in place while an appeal is reviewed.
        </p>
        <p>
          You can also use the <Link href="/contact">Contact and grievances</Link> details for
          unresolved concerns. Named grievance and escalation details will be confirmed before
          public launch.
        </p>
      </section>

      <section className="legal-callout legal-callout-danger">
        <h2>Emergencies</h2>
        <p>
          Zonbify is not an emergency service; contact local emergency services for immediate
          danger.
        </p>
      </section>
    </LegalPage>
  );
}

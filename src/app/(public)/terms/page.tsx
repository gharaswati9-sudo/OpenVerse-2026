import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/rights/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The rules for using the Zonbify pilot.",
};

export default function TermsPage() {
  return (
    <LegalPage
      current="/terms"
      title="Terms of service"
      summary="The rules for using the Zonbify pilot, including accounts, community content, quests, moderation and account deletion."
    >
      <section>
        <h2>1. Who can use Zonbify</h2>
        <p>
          Zonbify is an <strong>18+ pilot</strong>. Do not create an account or use the service if
          you are under 18. You must provide accurate information, keep your Google sign-in secure,
          and use one account per person. You are responsible for activity through your account.
        </p>
        <p>
          Zonbify is in an early pilot. Features may change, be limited or be discontinued, and
          access may be paused for maintenance or safety work.
        </p>
      </section>

      <section>
        <h2>2. What Zonbify is</h2>
        <p>
          Zonbify is a location-aware community platform where people discover Zones, learn skills,
          form teams, take on quests, share evidence and build a portfolio. Zonbify is not an
          employer, a background-check provider, a school or a guarantee of any opportunity, reward
          or outcome.
        </p>
        <p>
          <strong>
            Zonbify is not an emergency service; contact local emergency services for immediate
            danger.
          </strong>
        </p>
      </section>

      <section>
        <h2>3. Your account and content</h2>
        <p>
          You keep ownership of content you create, such as profile details, Zone posts, comments,
          quest submissions, evidence and portfolio items. You give Zonbify a limited licence to
          host, display, reproduce and adapt that content only to operate, secure and moderate the
          platform.
        </p>
        <p>
          Do not post content that is illegal, infringing, hateful, harassing, sexually explicit,
          misleading, or that exposes another person&apos;s private information or exact location.
          You must have the right to upload any file or evidence you submit.
        </p>
        <p>
          If you ask us to delete your account, community content you authored may remain attached
          to an anonymized account as described in the{" "}
          <Link href="/retention">Retention policy</Link>. Profile details, private data and active
          account access are removed.
        </p>
      </section>

      <section>
        <h2>4. Acceptable use and unsafe quests</h2>
        <p>
          Follow the <Link href="/guidelines">Community guidelines</Link>,{" "}
          <Link href="/safety">Safety policy</Link> and{" "}
          <Link href="/reporting">Reporting policy</Link>. You may not use Zonbify to plan or
          promote <strong>unsafe quests or activities</strong>, including trespassing, breaking and
          entering, stalking or following people, doxxing, harassment or dares, weapons or
          explosives, drug or other illegal activity, or physical challenges that put people at risk
          without consent and a safety plan.
        </p>
        <p>
          Zone owners may add reasonable rules for their Zones, but those rules cannot override
          these terms or the safety policies. Report content or behaviour that breaks the rules.
        </p>
      </section>

      <section>
        <h2>5. Zones, quests, XP and badges</h2>
        <p>
          Zones are run by community owners with visible roles and rules. Quests and evidence are
          reviewed by peers, mentors or moderators. XP, levels and badges are recognition only: they
          have no cash value, cannot be transferred or sold, and do not create an employment,
          education or professional qualification.
        </p>
        <p>
          The pilot core features are free. Optional tools for organisations may be offered later
          and will not buy a competitive advantage or bypass moderation.
        </p>
      </section>

      <section>
        <h2>6. Moderation and enforcement</h2>
        <p>
          We may review reports, hide or remove content, restrict features, suspend or terminate
          accounts, and preserve safety records or audit logs where needed to protect people or
          comply with law. We aim to apply rules consistently and proportionately. You can appeal a
          moderation decision as explained in the <Link href="/reporting">Reporting policy</Link>.
        </p>
      </section>

      <section>
        <h2>7. Disclaimers and liability</h2>
        <p>
          The pilot is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis. We
          work to keep it safe and available but cannot promise uninterrupted service or that all
          content is accurate. To the extent permitted by applicable law, Zonbify is not liable for
          indirect or consequential loss, or for interactions between members that happen outside
          the platform. Nothing in these terms excludes liability that cannot legally be excluded.
        </p>
      </section>

      <section>
        <h2>8. Changes, governing law and contact</h2>
        <p>
          We may update these terms as the pilot develops and will change the date above when we do.
          If a change is material, we will provide reasonable notice. These terms are intended to be
          governed by the laws applicable in India, without limiting mandatory protections in your
          local law.
        </p>
        <p>
          Questions or notices: <a href="mailto:contact@zonbify.app">contact@zonbify.app</a>. The
          named grievance contact and final legal review will be confirmed before public launch.
        </p>
      </section>
    </LegalPage>
  );
}

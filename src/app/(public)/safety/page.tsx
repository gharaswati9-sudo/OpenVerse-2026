import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/rights/LegalPage";

export const metadata: Metadata = {
  title: "Safety Policy",
  description: "How Zonbify handles location privacy, safer meetings, reporting and emergencies.",
};

export default function SafetyPage() {
  return (
    <LegalPage
      current="/safety"
      title="Safety policy"
      summary="How we protect location privacy, how to meet safely, and what to do in an emergency or if something goes wrong."
    >
      <section>
        <h2>Location privacy</h2>
        <ul>
          <li>
            <strong>No exact public location:</strong> precise user location is never shown publicly
            and profiles never display coordinates.
          </li>
          <li>
            <strong>Approximate discovery:</strong> location discovery uses opt-in coarse area
            information. It is off unless you enable it.
          </li>
          <li>
            <strong>No live user maps and no background tracking:</strong> there is no live user map
            and we do not track you in the background.
          </li>
          <li>
            <strong>Reset any time:</strong> turn off discovery and clear coarse location and saved
            places from <Link href="/settings">Settings</Link>.
          </li>
          <li>
            <strong>Optional people layer:</strong> the discovery layer for people is opt-in and can
            be left off while you still use Zones and quests.
          </li>
        </ul>
      </section>

      <section>
        <h2>Meeting and taking part safely</h2>
        <ul>
          <li>Meet in public places and tell someone where you are going.</li>
          <li>Arrange your own transport and keep a way to leave.</li>
          <li>Do not share your home address, workplace, exact location or financial details.</li>
          <li>Consent is required and can be withdrawn at any time.</li>
          <li>Never feel pressured to do a quest or physical activity that feels unsafe.</li>
          <li>
            Check Zone and quest details before joining, and ask questions if something is unclear.
          </li>
        </ul>
      </section>

      <section>
        <h2>Unsafe quests and content</h2>
        <p>
          Prohibited unsafe quests include trespassing, stalking, doxxing, harassment dares,
          weapons, illegal activity and risky physical challenges without consent and safety
          precautions. Report anything that encourages these. See the{" "}
          <Link href="/guidelines">Community guidelines</Link> for the full list.
        </p>
      </section>

      <section>
        <h2>Report, block and mute</h2>
        <p>
          Use the report control on content or profiles, or contact us if you cannot find it. Block
          or mute people you do not want to interact with. Reports are reviewed by moderators and
          kept confidential. The <Link href="/reporting">Reporting policy</Link> explains what to
          include and how appeals work.
        </p>
      </section>

      <section>
        <h2>Account security</h2>
        <p>
          Sign-in uses Google. Protect your Google account, sign out on shared devices and tell us
          if you believe your Zonbify account is compromised. Do not share passwords or verification
          details with other members.
        </p>
      </section>

      <section className="legal-callout legal-callout-danger">
        <h2>Emergency</h2>
        <p>
          Zonbify is not an emergency service; contact local emergency services for immediate
          danger. Do not wait for a moderation review if someone is at immediate risk.
        </p>
      </section>
    </LegalPage>
  );
}

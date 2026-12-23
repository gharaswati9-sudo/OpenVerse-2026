import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/rights/LegalPage";

export const metadata: Metadata = {
  title: "Community Guidelines",
  description: "How to take part safely and respectfully in the Zonbify pilot.",
};

export default function GuidelinesPage() {
  return (
    <LegalPage
      current="/guidelines"
      title="Community guidelines"
      summary="How to take part safely and respectfully in Zones, quests, teams and evidence."
    >
      <section>
        <h2>Our baseline</h2>
        <p>
          Zonbify is an 18+ pilot built around learning, collaboration and real-world quests. Treat
          people with respect, assume good faith, and remember that not everyone has the same
          experience, mobility, schedule or comfort level.
        </p>
      </section>

      <section>
        <h2>Do</h2>
        <ul>
          <li>Keep Zone rules clear, visible and fair, and apply them consistently.</li>
          <li>Give useful feedback on evidence and quests without humiliating anyone.</li>
          <li>Ask before sharing someone else&apos;s work, photo, story or contact details.</li>
          <li>Use block, mute and report tools when something feels wrong.</li>
          <li>Be honest about your skills and what you actually contributed.</li>
        </ul>
      </section>

      <section>
        <h2>Do not</h2>
        <ul>
          <li>Harass, threaten, stalk, bully, dox, impersonate or discriminate against anyone.</li>
          <li>Post hateful, sexually explicit, violent or exploitative content.</li>
          <li>Spam, run scams, mislead people, or manipulate votes and evidence.</li>
          <li>
            Share another person&apos;s exact location, private contact info or images without
            consent.
          </li>
          <li>Use Zonbify to break the law or bypass moderation.</li>
        </ul>
      </section>

      <section>
        <h2>Prohibited unsafe quests</h2>
        <p>
          Some activities are never allowed as quests, evidence or dares: trespassing, breaking into
          places, stalking or following people, doxxing, harassment dares, weapons or explosives,
          drug or other illegal activity, and physical challenges that create a risk to health or
          safety without informed consent and proper precautions. Do not use quests to encourage
          contact with vulnerable people or to collect sensitive information about others.
        </p>
      </section>

      <section>
        <h2>Evidence and portfolio items</h2>
        <p>
          Only upload work you created or have permission to share. Blur or avoid faces, number
          plates, addresses, documents and other personal details unless the person consented and it
          is necessary for the quest. Do not expose exact locations of people. Evidence review is
          about proof of effort, not popularity.
        </p>
      </section>

      <section>
        <h2>Moderation and appeals</h2>
        <p>
          Reports are reviewed by moderators. We may hide or remove content, restrict features,
          suspend accounts or take other proportionate action. Reporter identities are kept private.
          You can appeal a decision using the{" "}
          <Link href="/reporting">Reporting and appeals policy</Link>. The{" "}
          <Link href="/safety">Safety policy</Link> explains how to meet and travel safely.
        </p>
      </section>
    </LegalPage>
  );
}

import type { ReactNode } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";

export const LEGAL_LAST_UPDATED = "23 December 2026";

const LEGAL_NAV = [
  { href: "/terms", label: "Terms of service" },
  { href: "/privacy", label: "Privacy notice" },
  { href: "/guidelines", label: "Community guidelines" },
  { href: "/safety", label: "Safety policy" },
  { href: "/reporting", label: "Reporting and appeals" },
  { href: "/retention", label: "Retention policy" },
  { href: "/contact", label: "Contact and grievances" },
];

export function LegalPage({
  current,
  title,
  summary,
  children,
}: {
  current: string;
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <div className="public-section legal-section">
      <div className="wrap legal-layout">
        <aside className="legal-toc" aria-label="Legal and safety pages">
          <Badge tone="sun">18+ pilot</Badge>
          <h2 className="legal-toc-title">Rights and safety</h2>
          <nav aria-label="Policy pages">
            <ul>
              {LEGAL_NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={item.href === current ? "legal-toc-link active" : "legal-toc-link"}
                    aria-current={item.href === current ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <p className="legal-toc-note">
            Account controls live in{" "}
            <Link href="/settings" className="text-link">
              Settings
            </Link>
            .
          </p>
        </aside>

        <article className="legal-article">
          <header className="legal-header">
            <p className="legal-eyebrow">Zonbify pilot · 18+</p>
            <h1>{title}</h1>
            <p className="lead">{summary}</p>
            <p className="legal-updated">Last updated: {LEGAL_LAST_UPDATED}</p>
          </header>

          <div className="legal-body">{children}</div>

          <aside className="legal-callout legal-emergency" aria-label="Emergency notice">
            <strong>Emergency notice:</strong> Zonbify is not an emergency service; contact local
            emergency services for immediate danger.
          </aside>
        </article>
      </div>
    </div>
  );
}

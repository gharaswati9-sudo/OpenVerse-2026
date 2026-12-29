import { getAppSession } from "@/lib/session";
import type { ReactNode } from "react";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/PublicHeader";

const FOOTER_LINKS = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/guidelines", label: "Guidelines" },
  { href: "/safety", label: "Safety" },
  { href: "/reporting", label: "Reporting" },
  { href: "/retention", label: "Retention" },
  { href: "/contact", label: "Contact" },
];

export default async function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="site-public">
      <PublicHeader signedIn={Boolean(await getAppSession())} />
      <main id="main-content" className="public-main legal-main">
        {children}
      </main>
      <footer className="public-footer legal-footer">
        <nav className="legal-footer-links" aria-label="Legal and safety policies">
          {FOOTER_LINKS.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
        <p>© 2026 Zonbify. Create your zone. Change your world.</p>
      </footer>
    </div>
  );
}

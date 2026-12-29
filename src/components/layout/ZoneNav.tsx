"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function ZoneNav() {
  const path = usePathname();
  return (
    <nav className="zone-switch" aria-label="Zones">
      {[
        ["/zones", "Directory"],
        ["/radar", "Nearby"],
        ["/zones/new", "Create a Zone"],
      ].map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MaterialIcon } from "@/components/layout/MaterialIcon";

interface AdminNavProps {
  platform: boolean;
  canAdmin: boolean;
}

const PLATFORM_ITEMS = [
  { href: "/admin", label: "Overview", icon: "shield" },
  { href: "/admin/reports", label: "Reports", icon: "flag" },
  { href: "/admin/cases", label: "Cases", icon: "inbox" },
  { href: "/admin/appeals", label: "Appeals", icon: "lock" },
  { href: "/admin/users", label: "Users", icon: "groups" },
  { href: "/admin/content", label: "Content", icon: "explore" },
  { href: "/admin/audit", label: "Audit log", icon: "timer" },
  { href: "/admin/health", label: "Health", icon: "info" },
] as const;

const ADMIN_ITEMS = [
  { href: "/admin/games", label: "Game catalog", icon: "sports_esports" },
  { href: "/admin/config", label: "Configuration", icon: "settings" },
] as const;

function activeFor(pathname: string, href: string): boolean {
  return href === "/admin"
    ? pathname === "/admin"
    : pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav({ platform, canAdmin }: AdminNavProps) {
  const pathname = usePathname();
  const items = platform
    ? [...PLATFORM_ITEMS, ...(canAdmin ? ADMIN_ITEMS : [])]
    : ([{ href: "/admin/zone", label: "Zone actions", icon: "shield" }] as const);

  return (
    <nav className="admin-nav" aria-label="Admin navigation">
      <div className="admin-nav-head">
        <MaterialIcon name="shield" size={18} aria-hidden="true" />
        <span>{platform ? "Admin" : "Zone moderation"}</span>
      </div>
      <div className="admin-nav-links">
        {items.map((item) => {
          const active = activeFor(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? "admin-nav-link active" : "admin-nav-link"}
              aria-current={active ? "page" : undefined}
            >
              <MaterialIcon name={item.icon} size={16} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

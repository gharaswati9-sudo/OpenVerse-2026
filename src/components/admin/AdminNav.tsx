"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  FileText,
  Flag,
  FolderOpen,
  Gauge,
  Gavel,
  ScrollText,
  Settings2,
  Shield,
  Users,
} from "lucide-react";

interface AdminNavProps {
  platform: boolean;
  canAdmin: boolean;
}

const PLATFORM_ITEMS = [
  { href: "/admin", label: "Overview", icon: Shield },
  { href: "/admin/reports", label: "Reports", icon: Flag },
  { href: "/admin/cases", label: "Cases", icon: FolderOpen },
  { href: "/admin/appeals", label: "Appeals", icon: Gavel },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/content", label: "Content", icon: FileText },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText },
  { href: "/admin/health", label: "Health", icon: Activity },
];

const ADMIN_ITEMS = [{ href: "/admin/config", label: "Configuration", icon: Settings2 }];

function activeFor(pathname: string, href: string): boolean {
  return href === "/admin"
    ? pathname === "/admin"
    : pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav({ platform, canAdmin }: AdminNavProps) {
  const pathname = usePathname();
  const items = platform
    ? [...PLATFORM_ITEMS, ...(canAdmin ? ADMIN_ITEMS : [])]
    : [{ href: "/admin/zone", label: "Zone actions", icon: BookOpen }];

  return (
    <nav className="admin-nav" aria-label="Admin navigation">
      <div className="admin-nav-head">
        <Gauge size={18} aria-hidden="true" />
        <span>{platform ? "Admin" : "Zone moderation"}</span>
      </div>
      <div className="admin-nav-links">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeFor(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? "admin-nav-link active" : "admin-nav-link"}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

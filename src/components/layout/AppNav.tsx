"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/layout/BrandMark";
import { MaterialIcon, type MaterialIconName } from "@/components/layout/MaterialIcon";
import { signOutAction } from "@/app/actions/auth-actions";

export const APP_NAV: ReadonlyArray<{
  href: string;
  label: string;
  icon: MaterialIconName;
}> = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/radar", label: "Radar", icon: "explore" },
  { href: "/zones", label: "Zones", icon: "groups" },
  { href: "/quests", label: "Quests", icon: "flag" },
  { href: "/activities", label: "Activities", icon: "event" },
  { href: "/learn", label: "Learn", icon: "school" },
  { href: "/games", label: "Games", icon: "timer" },
  { href: "/inbox", label: "Inbox", icon: "inbox" },
  { href: "/profile", label: "Profile", icon: "person" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

const MOBILE_NAV = APP_NAV.filter((item) =>
  ["/home", "/radar", "/zones", "/learn", "/profile"].includes(item.href),
);

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface SideNavProps {
  name: string;
  username: string;
  image?: string | null;
  platformRole?: "member" | "moderator" | "admin";
  collapsed: boolean;
  onToggle: () => void;
}

export function SideNav({ name, username, platformRole, collapsed, onToggle }: SideNavProps) {
  const pathname = usePathname();
  const navItems =
    platformRole && platformRole !== "member"
      ? [...APP_NAV, { href: "/admin", label: "Admin", icon: "shield" as const }]
      : APP_NAV;

  return (
    <aside className="app-sidebar" aria-label="App navigation">
      <button
        type="button"
        className="side-collapse-btn"
        onClick={onToggle}
        aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
        aria-expanded={!collapsed}
        aria-controls="app-side-nav"
        title={collapsed ? "Expand navigation" : "Collapse navigation"}
      >
        <MaterialIcon name={collapsed ? "chevron_right" : "chevron_left"} size={18} />
      </button>
      <div className="side-head">
        <BrandMark text={!collapsed} />
      </div>
      <nav id="app-side-nav" className="side-nav" aria-label="Main">
        {navItems.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              aria-label={collapsed ? item.label : undefined}
              title={collapsed ? item.label : undefined}
            >
              <MaterialIcon name={item.icon} size={18} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="side-foot">
        <div className="side-user">
          <strong>{name}</strong>
          <span className="muted">@{username}</span>
        </div>
        <form action={signOutAction}>
          <button
            type="submit"
            className="btn btn-ghost btn-sm btn-block side-signout"
            aria-label={collapsed ? "Sign out" : undefined}
            title={collapsed ? "Sign out" : undefined}
          >
            <MaterialIcon name="logout" size={18} />
            <span className="side-label">Sign out</span>
          </button>
        </form>
      </div>
    </aside>
  );
}

export function MobileTopBar() {
  return (
    <header className="app-topbar" aria-label="App top bar">
      <span className="app-topbar-spacer" aria-hidden="true" />
      <div className="app-topbar-brand">
        <BrandMark />
      </div>
      <div className="app-topbar-actions">
        <Link href="/inbox" className="btn btn-ghost btn-sm btn-icon" aria-label="Inbox">
          <MaterialIcon name="inbox" size={19} />
        </Link>
      </div>
    </header>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  return (
    <nav className="bottom-nav" aria-label="Primary mobile navigation">
      {MOBILE_NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(pathname, item.href) ? "page" : undefined}
        >
          <MaterialIcon name={item.icon} size={21} />
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

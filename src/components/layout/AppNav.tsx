"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/layout/BrandMark";
import { MaterialIcon, type MaterialIconName } from "@/components/layout/MaterialIcon";
import { signOutAction } from "@/app/actions/auth-actions";

const COMMUNITY_NAV = [
  { href: "/activities", label: "Activities", icon: "event" },
  { href: "/quests", label: "Quests", icon: "flag" },
] as const;

const MOBILE_NAV = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/games", label: "Games", icon: "sports_esports" },
  { href: "/radar", label: "Discover", icon: "explore" },
  { href: "/zones", label: "Zones", icon: "groups" },
  { href: "/profile", label: "Profile", icon: "person" },
] as const;

export const APP_NAV: ReadonlyArray<{
  href: string;
  label: string;
  icon: MaterialIconName;
}> = [
  ...MOBILE_NAV,
  ...COMMUNITY_NAV,
  { href: "/inbox", label: "Inbox", icon: "inbox" },
];

function NavigationProgress() {
  const { pending } = useLinkStatus();
  return pending ? <i className="navigation-progress" aria-hidden="true" /> : null;
}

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
              <NavigationProgress />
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
  const pathname = usePathname();
  return (
    <header className="app-topbar" aria-label="App top bar">
      <div className="app-topbar-brand">
        <BrandMark />
      </div>
      <nav className="community-nav" aria-label="Community">
        {COMMUNITY_NAV.map(({ href, label, icon }) => (
          <Link key={href} href={href} aria-current={isActive(pathname, href) ? "page" : undefined}>
            <MaterialIcon name={icon} size={16} />
            {label}
            <NavigationProgress />
          </Link>
        ))}
      </nav>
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
          <NavigationProgress />
        </Link>
      ))}
    </nav>
  );
}

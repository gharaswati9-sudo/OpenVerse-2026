"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/layout/BrandMark";
import { MaterialIcon, type MaterialIconName } from "@/components/layout/MaterialIcon";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PUBLIC_LINKS: ReadonlyArray<{
  href: string;
  label: string;
  icon: MaterialIconName;
}> = [
  { href: "/#how", label: "How it works", icon: "info" },
  { href: "/#explore", label: "Explore", icon: "explore" },
  { href: "/#safety", label: "Safety", icon: "shield" },
  { href: "/#roadmap", label: "Roadmap", icon: "map" },
];

export function PublicHeader() {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const open = openPath === pathname;
  const collapsed = useSyncExternalStore(
    (notify) => {
      window.addEventListener("zb-public-sidebar-change", notify);
      return () => window.removeEventListener("zb-public-sidebar-change", notify);
    },
    () => document.cookie.split("; ").includes("zb_public_sidebar=1"),
    () => false,
  );

  function toggleSidebar() {
    const next = !collapsed;
    document.cookie = `zb_public_sidebar=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
    window.dispatchEvent(new Event("zb-public-sidebar-change"));
  }

  useEffect(() => {
    if (!open) return;

    function closeOnKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenPath(null);
    }

    function closeOnOutsideClick(event: PointerEvent) {
      if (!headerRef.current?.contains(event.target as Node)) setOpenPath(null);
    }

    const desktop = window.matchMedia("(min-width: 901px)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setOpenPath(null);
    }

    window.addEventListener("keydown", closeOnKey);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      window.removeEventListener("keydown", closeOnKey);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [open]);

  return (
    <header
      ref={headerRef}
      className={collapsed ? "site-header public-sidebar-collapsed" : "site-header"}
    >
      <BrandMark />
      <nav id="public-nav" className={open ? "side-nav open" : "side-nav"} aria-label="Main">
        {PUBLIC_LINKS.map((link) => (
          <Link key={link.href} href={link.href} onClick={() => setOpenPath(null)}>
            <MaterialIcon name={link.icon} size={18} />
            <span>{link.label}</span>
          </Link>
        ))}
        <Link href="/signin" onClick={() => setOpenPath(null)}>
          <MaterialIcon name="login" size={18} />
          <span>Sign in</span>
        </Link>
      </nav>
      <div className="site-header-actions side-foot">
        <ThemeToggle />
        <Link href="/signin" className={cn(buttonVariants({ variant: "primary", size: "sm" }))}>
          Join the pilot
        </Link>
        <button
          type="button"
          className="side-collapse-btn public-collapse-btn"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand navigation" : "Collapse navigation"}
        >
          <MaterialIcon name={collapsed ? "chevron_right" : "chevron_left"} size={18} />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-icon site-menu-toggle"
          aria-expanded={open}
          aria-controls="public-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpenPath((current) => (current === pathname ? null : pathname))}
        >
          <MaterialIcon name={open ? "close" : "menu"} size={18} />
        </button>
      </div>
    </header>
  );
}

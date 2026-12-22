"use client";

import { useState } from "react";
import { MobileBottomNav, MobileTopBar, SideNav } from "@/components/layout/AppNav";

interface AppShellProps {
  children: React.ReactNode;
  name: string;
  username: string;
  image?: string | null;
  initialCollapsed: boolean;
}

export function AppShell({ children, name, username, image, initialCollapsed }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggleSidebar() {
    setCollapsed((current) => {
      const next = !current;
      document.cookie = `zb_sidebar=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }

  return (
    <div className={collapsed ? "app-shell sidebar-collapsed" : "app-shell"}>
      <SideNav
        name={name}
        username={username}
        image={image}
        collapsed={collapsed}
        onToggle={toggleSidebar}
      />
      <MobileTopBar />
      <main id="main-content" className="app-main">
        <div className="app-page">{children}</div>
      </main>
      <MobileBottomNav />
    </div>
  );
}

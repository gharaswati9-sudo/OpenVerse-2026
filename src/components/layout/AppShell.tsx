"use client";

import { useState } from "react";
import { MobileBottomNav, MobileTopBar, SideNav } from "@/components/layout/AppNav";

interface AppShellProps {
  children: React.ReactNode;
  name: string;
  username: string;
  image?: string | null;
  platformRole?: "member" | "moderator" | "admin";
  initialCollapsed: boolean;
  announcements?: Array<{ id: string; body: string; tone: "info" | "warning" | "success" }>;
}

export function AppShell({
  children,
  name,
  username,
  image,
  platformRole,
  initialCollapsed,
  announcements = [],
}: AppShellProps) {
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
        platformRole={platformRole}
        collapsed={collapsed}
        onToggle={toggleSidebar}
      />
      <MobileTopBar />
      <main id="main-content" className="app-main">
        {announcements.length > 0 ? (
          <div className="global-announcements" role="status" aria-label="Platform announcements">
            {announcements.map((item) => (
              <div key={item.id} className={`global-announcement tone-${item.tone}`}>
                {item.body}
              </div>
            ))}
          </div>
        ) : null}
        <div className="app-page">{children}</div>
      </main>
      <MobileBottomNav />
    </div>
  );
}

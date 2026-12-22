"use client";

import { MaterialIcon } from "@/components/layout/MaterialIcon";

export function ThemeScript() {
  const script = `(function(){try{var t=localStorage.getItem('zb-theme');if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}

export function ThemeToggle() {
  function toggle() {
    const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("zb-theme", next);
    } catch {
      // localStorage can be unavailable in private mode; theme still applies for the session.
    }
  }

  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm btn-icon theme-toggle"
      onClick={toggle}
      aria-label="Toggle light or dark theme"
      title="Toggle light or dark theme"
    >
      <MaterialIcon name="light_mode" size={18} className="theme-icon theme-icon-sun" />
      <MaterialIcon name="dark_mode" size={18} className="theme-icon theme-icon-moon" />
    </button>
  );
}

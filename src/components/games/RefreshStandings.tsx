"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

export function RefreshStandings() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const target = button.current;
    if (!target) return;
    let visible = false;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(target);
    const timer = setInterval(() => {
      if (visible && !document.hidden && !target.disabled) start(() => router.refresh());
    }, 30000);
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, [router]);
  return (
    <button
      ref={button}
      className="btn btn-ghost btn-sm"
      onClick={() => start(() => router.refresh())}
      disabled={pending}
    >
      {pending ? "Updating..." : "Refresh scores"}
    </button>
  );
}

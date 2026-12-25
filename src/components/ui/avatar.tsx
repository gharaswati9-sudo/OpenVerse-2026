import Image from "next/image";
import { cn } from "@/lib/utils";

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: "sm" | "default" | "lg";
  className?: string;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Z";
  const first = parts[0]?.[0] ?? "Z";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return `${first}${last}`.toUpperCase();
}

export function Avatar({ src, name, size = "default", className }: AvatarProps) {
  const sizeClass = size === "default" ? "" : `avatar-${size}`;
  return (
    <span className={cn("avatar", sizeClass, className)} aria-hidden="true">
      {src ? (
        <Image src={src} alt="" width={112} height={112} referrerPolicy="no-referrer" unoptimized />
      ) : (
        initials(name)
      )}
    </span>
  );
}

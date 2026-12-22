import * as React from "react";
import { cn } from "@/lib/utils";

type BadgeTone = "pink" | "sun" | "coral" | "ink" | "lilac" | "brand" | "success" | "danger";

export function Badge({
  className,
  tone = "pink",
  ...props
}: React.ComponentProps<"span"> & { tone?: BadgeTone }) {
  const toneClass = tone === "pink" ? "" : `tag-${tone}`;
  return <span className={cn("tag", toneClass, className)} {...props} />;
}

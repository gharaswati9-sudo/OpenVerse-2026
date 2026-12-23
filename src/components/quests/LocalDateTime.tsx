"use client";

import { useSyncExternalStore } from "react";
import { formatInTimeZone, formatUtcDateTime } from "@/lib/time";

const subscribeNoop = () => () => {};

/**
 * Shows an instant in the viewer's own timezone. The server and first client
 * pass show UTC (deterministic SSR); after hydration it switches to the browser
 * timezone so deadlines match the user's local clock.
 */
export function LocalDateTime({ value }: { value: string }) {
  const timeZone = useSyncExternalStore(
    subscribeNoop,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => null,
  );
  const text = (timeZone && formatInTimeZone(value, timeZone)) || formatUtcDateTime(value);

  return (
    <time dateTime={value} suppressHydrationWarning>
      {text}
    </time>
  );
}

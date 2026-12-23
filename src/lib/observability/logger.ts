import { sanitizeLogFields } from "./scrub";

export type LogLevel = "info" | "warn" | "error";

/** Writes one JSON log line with sensitive fields redacted. */
export function logEvent(
  level: LogLevel,
  event: string,
  fields: Record<string, unknown> = {},
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...sanitizeLogFields(fields),
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

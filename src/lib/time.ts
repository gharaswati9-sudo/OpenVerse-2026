// Timezone helpers: wall-clock time in an IANA timezone <-> UTC instant.

export const WALL_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function partsInZone(instant: Date, timeZone: string): Record<string, number> {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return parts;
}

/**
 * Converts a wall-clock string (YYYY-MM-DDTHH:mm) in an IANA timezone into the
 * matching UTC Date. Runs two passes so DST offsets settle.
 */
export function zonedWallTimeToUtc(local: string, timeZone: string): Date {
  if (!WALL_TIME_PATTERN.test(local)) {
    throw new RangeError("Use YYYY-MM-DDTHH:mm format");
  }
  if (!isValidTimeZone(timeZone)) {
    throw new RangeError("Unknown timezone");
  }
  const [datePart, timePart] = local.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  if (Number.isNaN(wallAsUtc)) throw new RangeError("Invalid date");

  let guess = wallAsUtc;
  for (let i = 0; i < 3; i += 1) {
    const p = partsInZone(new Date(guess), timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second ?? 0);
    const diff = wallAsUtc - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

export function formatInTimeZone(instant: string | Date, timeZone: string): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime()) || !isValidTimeZone(timeZone)) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function formatDateInTimeZone(instant: string | Date, timeZone: string): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime()) || !isValidTimeZone(timeZone)) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** Locale-independent calendar date in UTC, safe for SSR + hydration (no client/server mismatch). */
export function formatUtcDate(instant: string | Date): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

/** Locale-independent UTC date + time, safe for SSR + hydration. */
export function formatUtcDateTime(instant: string | Date): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

/** Converts a YYYY-MM-DD filter into an inclusive start / exclusive end UTC instant. */
export function dateFilterToUtcRange(
  from?: string,
  to?: string,
): { fromUtc: string | null; toUtc: string | null } {
  const parse = (value: string | undefined, endOfDay: boolean): string | null => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) return null;
    if (endOfDay) date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString();
  };
  return { fromUtc: parse(from, false), toUtc: parse(to, true) };
}

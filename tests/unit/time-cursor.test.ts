import { describe, expect, it } from "vitest";
import {
  WALL_TIME_PATTERN,
  dateFilterToUtcRange,
  formatDateInTimeZone,
  formatInTimeZone,
  isValidTimeZone,
  zonedWallTimeToUtc,
} from "@/lib/time";
import { cursorInt, cursorIsoDate, cursorUuid, decodeCursor, encodeCursor } from "@/lib/cursor";

describe("timezone helpers", () => {
  it("validates timezones and wall-clock format", () => {
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(WALL_TIME_PATTERN.test("2026-12-24T09:00")).toBe(true);
    expect(WALL_TIME_PATTERN.test("2026-12-24 09:00")).toBe(false);
  });

  it("converts zoned wall-clock times to UTC", () => {
    expect(zonedWallTimeToUtc("2026-01-15T09:00", "Asia/Kolkata").toISOString()).toBe(
      "2026-01-15T03:30:00.000Z",
    );
    expect(zonedWallTimeToUtc("2026-01-15T09:00", "Europe/Berlin").toISOString()).toBe(
      "2026-01-15T08:00:00.000Z",
    );
    expect(zonedWallTimeToUtc("2026-07-15T09:00", "Europe/Berlin").toISOString()).toBe(
      "2026-07-15T07:00:00.000Z",
    );
    expect(zonedWallTimeToUtc("2026-01-15T09:00", "UTC").toISOString()).toBe(
      "2026-01-15T09:00:00.000Z",
    );
  });

  it("handles DST boundaries safely", () => {
    // 2026-03-29 02:30 does not exist in Berlin (clocks jump 02:00 -> 03:00).
    const instant = zonedWallTimeToUtc("2026-03-29T02:30", "Europe/Berlin");
    expect(Number.isNaN(instant.getTime())).toBe(false);
    // After the jump, Berlin is UTC+2.
    expect(zonedWallTimeToUtc("2026-03-29T09:00", "Europe/Berlin").toISOString()).toBe(
      "2026-03-29T07:00:00.000Z",
    );
    // Before the jump, Berlin is UTC+1.
    expect(zonedWallTimeToUtc("2026-03-29T01:30", "Europe/Berlin").toISOString()).toBe(
      "2026-03-29T00:30:00.000Z",
    );
  });

  it("rejects malformed input and unknown timezones", () => {
    expect(() => zonedWallTimeToUtc("2026-12-24 09:00", "UTC")).toThrow(RangeError);
    expect(() => zonedWallTimeToUtc("2026-12-24T09:00", "Not/AZone")).toThrow(RangeError);
  });

  it("formats instants in a timezone and returns empty strings for bad input", () => {
    expect(formatInTimeZone("2026-01-15T03:30:00.000Z", "Asia/Kolkata")).toContain("2026");
    expect(formatInTimeZone("2026-01-15T03:30:00.000Z", "Asia/Kolkata")).toContain("9:00");
    expect(formatDateInTimeZone("2026-01-15T03:30:00.000Z", "Asia/Kolkata")).toContain("9:00");
    expect(formatInTimeZone("not-a-date", "UTC")).toBe("");
    expect(formatInTimeZone("2026-01-15T03:30:00.000Z", "Bad/Zone")).toBe("");
    expect(formatDateInTimeZone("not-a-date", "UTC")).toBe("");
  });

  it("converts inclusive date filters into half-open UTC ranges", () => {
    expect(dateFilterToUtcRange()).toEqual({ fromUtc: null, toUtc: null });
    expect(dateFilterToUtcRange("2026-12-01", "2026-12-31")).toEqual({
      fromUtc: "2026-12-01T00:00:00.000Z",
      toUtc: "2027-01-01T00:00:00.000Z",
    });
    expect(dateFilterToUtcRange("bad", "2026-12-31")).toEqual({
      fromUtc: null,
      toUtc: "2027-01-01T00:00:00.000Z",
    });
  });
});

describe("cursor helpers", () => {
  it("round-trips cursor payloads", () => {
    const encoded = encodeCursor({ d: 12.5, id: "11111111-2222-3333-4444-555555555555" });
    expect(decodeCursor(encoded)).toEqual({ d: 12.5, id: "11111111-2222-3333-4444-555555555555" });
    expect(encoded).not.toContain("11111111");
  });

  it("returns null for missing, malformed, oversized or non-object cursors", () => {
    expect(decodeCursor(null)).toBeNull();
    expect(decodeCursor("")).toBeNull();
    expect(decodeCursor("!!!")).toBeNull();
    expect(decodeCursor("a".repeat(513))).toBeNull();
    const arrayCursor = Buffer.from(JSON.stringify([1, 2]), "utf8").toString("base64url");
    expect(decodeCursor(arrayCursor)).toBeNull();
    const scalarCursor = Buffer.from(JSON.stringify("hello"), "utf8").toString("base64url");
    expect(decodeCursor(scalarCursor)).toBeNull();
  });

  it("extracts cursor fields defensively", () => {
    expect(cursorUuid("11111111-2222-3333-4444-555555555555")).toBe(
      "11111111-2222-3333-4444-555555555555",
    );
    expect(cursorUuid("not-a-uuid")).toBeNull();
    expect(cursorUuid(123)).toBeNull();
    expect(cursorIsoDate("2026-12-22T10:00:00+05:30")).toBe("2026-12-22T04:30:00.000Z");
    expect(cursorIsoDate("nope")).toBeNull();
    expect(cursorIsoDate(42)).toBeNull();
    expect(cursorInt(5, 0, 10)).toBe(5);
    expect(cursorInt(0, 0, 10)).toBe(0);
    expect(cursorInt(11, 0, 10)).toBeNull();
    expect(cursorInt(-1, 0, 10)).toBeNull();
    expect(cursorInt(5.5, 0, 10)).toBeNull();
    expect(cursorInt("5", 0, 10)).toBeNull();
  });
});

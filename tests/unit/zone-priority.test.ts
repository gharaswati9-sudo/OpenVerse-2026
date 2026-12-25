import { describe, expect, it } from "vitest";
import { sortByOwnZoneFirst } from "@/lib/zone-priority";

describe("sortByOwnZoneFirst", () => {
  it("puts items in the viewer's own Zones first and preserves order within each group", () => {
    const own = new Set(["zone-a"]);
    const items = [
      { id: "1", zoneId: "zone-b" },
      { id: "2", zoneId: "zone-a" },
      { id: "3", zoneId: "zone-b" },
      { id: "4", zoneId: "zone-a" },
      { id: "5", zoneId: null },
    ];
    expect(sortByOwnZoneFirst(items, own).map((item) => item.id)).toEqual([
      "2",
      "4",
      "1",
      "3",
      "5",
    ]);
  });
});

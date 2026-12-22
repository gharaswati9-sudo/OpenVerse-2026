import { describe, expect, it } from "vitest";
import {
  buildMapTilerTileUrl,
  MAP_ATTRIBUTION,
  MAPTILER_STYLE_URL_TEMPLATE,
} from "@/lib/maps/config";

describe("map config", () => {
  it("builds a MapTiler tile URL with the key substituted", () => {
    const url = buildMapTilerTileUrl("abc123");
    expect(url).toBe("https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=abc123");
    expect(url).not.toContain("{key}");
    expect(MAPTILER_STYLE_URL_TEMPLATE).toContain("{z}/{x}/{y}");
  });

  it("trims and encodes the key", () => {
    expect(buildMapTilerTileUrl("  a b  ")).toContain("key=a%20b");
  });

  it("keeps the required MapTiler attribution", () => {
    expect(MAP_ATTRIBUTION).toBe("© MapTiler © OpenStreetMap contributors");
  });
});

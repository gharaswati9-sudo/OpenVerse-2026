import { describe, expect, it } from "vitest";
import {
  COARSE_DECIMALS,
  DEFAULT_RADIUS_KM,
  MAX_RADIUS_KM,
  bandForKm,
  bandForOrder,
  boundingBox,
  encodeGeohash,
  haversineKm,
  normalizeCoarsePoint,
  roundCoarse,
} from "@/lib/maps/geo";
import { nearestBuiltInCity, searchBuiltInCities } from "@/lib/maps/cities";
import {
  canUsePeopleLayer,
  clampRadius,
  buildBoundedArea,
  boxIsUsable,
  discoveryUsesArea,
  distanceBandOrderLimit,
  locationSummary,
} from "@/modules/discovery/policy";
import {
  accessibilityFilterSchema,
  discoveryQuerySchema,
  locationActionSchema,
  savedPlaceInputSchema,
} from "@/modules/discovery/schema";

describe("coarse geo helpers", () => {
  it("rounds coordinates to two decimals and normalizes negative zero", () => {
    expect(COARSE_DECIMALS).toBe(2);
    expect(roundCoarse(12.9716)).toBe(12.97);
    expect(roundCoarse(77.5946)).toBe(77.59);
    expect(roundCoarse(-0.004)).toBe(0);
    expect(Object.is(roundCoarse(-0.004), 0)).toBe(true);
    expect(roundCoarse(1.006)).toBe(1.01);
    expect(() => roundCoarse(Number.NaN)).toThrow(RangeError);
  });

  it("validates coordinate bounds in normalizeCoarsePoint", () => {
    expect(normalizeCoarsePoint(12.9716, 77.5946)).toEqual({ lat: 12.97, lng: 77.59 });
    expect(() => normalizeCoarsePoint(91, 0)).toThrow(RangeError);
    expect(() => normalizeCoarsePoint(0, 181)).toThrow(RangeError);
    expect(() => normalizeCoarsePoint(Number.POSITIVE_INFINITY, 0)).toThrow(RangeError);
  });

  it("computes haversine distances", () => {
    expect(haversineKm({ lat: 12.97, lng: 77.59 }, { lat: 12.97, lng: 77.59 })).toBe(0);
    const oneDegree = haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 });
    expect(oneDegree).toBeGreaterThan(111);
    expect(oneDegree).toBeLessThan(111.3);
    const bengaluruToMumbai = haversineKm({ lat: 12.97, lng: 77.59 }, { lat: 19.08, lng: 72.88 });
    expect(bengaluruToMumbai).toBeGreaterThan(830);
    expect(bengaluruToMumbai).toBeLessThan(860);
  });

  it("maps distances into coarse bands", () => {
    expect(bandForKm(0).key).toBe("under_2km");
    expect(bandForKm(1.99).key).toBe("under_2km");
    expect(bandForKm(2).key).toBe("2_5km");
    expect(bandForKm(4.9).key).toBe("2_5km");
    expect(bandForKm(5).key).toBe("5_10km");
    expect(bandForKm(9.99).key).toBe("5_10km");
    expect(bandForKm(10).key).toBe("10_25km");
    expect(bandForKm(25).key).toBe("25_50km");
    expect(bandForKm(49.9).key).toBe("25_50km");
    expect(bandForKm(50).key).toBe("50_plus_km");
    expect(bandForKm(Number.POSITIVE_INFINITY).key).toBe("under_2km");
    expect(bandForKm(Number.NaN).key).toBe("under_2km");
    expect(bandForKm(-5).key).toBe("under_2km");
    expect(bandForOrder(3)).toEqual({ key: "10_25km", label: "10–25 km", order: 3 });
  });

  it("builds bounded boxes around a coarse point", () => {
    const box = boundingBox({ lat: 12.97, lng: 77.59 }, 25);
    expect(box.minLat).toBeLessThan(12.97);
    expect(box.maxLat).toBeGreaterThan(12.97);
    expect(box.minLng).toBeLessThan(77.59);
    expect(box.maxLng).toBeGreaterThan(77.59);
    expect(box.maxLat - box.minLat).toBeLessThan(1);

    const huge = boundingBox({ lat: 0, lng: 0 }, 100_000);
    expect(huge.minLat).toBeGreaterThanOrEqual(-90);
    expect(huge.maxLat).toBeLessThanOrEqual(90);
    expect(huge.minLng).toBeGreaterThanOrEqual(-180);
    expect(huge.maxLng).toBeLessThanOrEqual(180);
    // Longitude span at the equator for the clamped max radius stays under 4 degrees.
    expect(huge.maxLng - huge.minLng).toBeLessThan(4);

    const polar = boundingBox({ lat: 89.9, lng: 0 }, 200);
    expect(polar.maxLat).toBeLessThanOrEqual(90);
    expect(Number.isFinite(polar.maxLng)).toBe(true);
  });

  it("encodes standard short geohash prefixes", () => {
    expect(encodeGeohash(57.64911, 10.40744, 5)).toBe("u4pru");
    expect(encodeGeohash(0, 0, 1)).toBe("s");
    expect(encodeGeohash(12.97, 77.59, 5)).toMatch(/^[0123456789bcdefghjkmnpqrstuvwxyz]{5}$/);
    expect(encodeGeohash(12.97, 77.59, 99).length).toBe(5);
    expect(encodeGeohash(12.97, 77.59, 0).length).toBe(1);
  });
});

describe("built-in city fallback", () => {
  it("finds cities manually without any provider", () => {
    expect(searchBuiltInCities("bengaluru")[0]?.label).toBe("Bengaluru, India");
    expect(searchBuiltInCities("mum")[0]?.label).toBe("Mumbai, India");
    expect(searchBuiltInCities("  london ")[0]?.label).toBe("London, United Kingdom");
    expect(searchBuiltInCities("a")).toEqual([]);
    expect(searchBuiltInCities("zzzzzz")).toEqual([]);
    expect(searchBuiltInCities("in", 3).length).toBeLessThanOrEqual(3);
  });

  it("finds the nearest built-in city within a distance cap", () => {
    expect(nearestBuiltInCity(12.9716, 77.5946)?.areaLabel).toBe("Bengaluru");
    expect(nearestBuiltInCity(0, -30)).toBeNull();
  });
});

describe("discovery policy bounds", () => {
  it("clamps radius between the minimum and maximum", () => {
    expect(clampRadius(undefined)).toBe(DEFAULT_RADIUS_KM);
    expect(clampRadius(Number.NaN)).toBe(DEFAULT_RADIUS_KM);
    expect(clampRadius(-10)).toBe(2);
    expect(clampRadius(0)).toBe(2);
    expect(clampRadius(1.4)).toBe(2);
    expect(clampRadius(24.6)).toBe(25);
    expect(clampRadius(300)).toBe(MAX_RADIUS_KM);
  });

  it("builds a bounded area with a usable box", () => {
    const area = buildBoundedArea({ lat: 12.97, lng: 77.59 }, 5000);
    expect(area.radiusKm).toBe(200);
    expect(boxIsUsable(area.box)).toBe(true);
    expect(area.box.minLat).toBeLessThanOrEqual(12.97);
    expect(area.box.maxLat).toBeGreaterThanOrEqual(12.97);
    expect(boxIsUsable({ minLat: 10, maxLat: 5, minLng: 0, maxLng: 1 })).toBe(false);
  });

  it("gates the people layer on flag + opt-in + discovery", () => {
    expect(
      canUsePeopleLayer({ flagEnabled: true, viewerOptIn: true, discoveryEnabled: true }),
    ).toBe(true);
    expect(
      canUsePeopleLayer({ flagEnabled: false, viewerOptIn: true, discoveryEnabled: true }),
    ).toBe(false);
    expect(
      canUsePeopleLayer({ flagEnabled: true, viewerOptIn: false, discoveryEnabled: true }),
    ).toBe(false);
    expect(
      canUsePeopleLayer({ flagEnabled: true, viewerOptIn: true, discoveryEnabled: false }),
    ).toBe(false);
  });

  it("recognizes area anchors, order limits and summaries", () => {
    expect(discoveryUsesArea({ lat: 12.97, lng: 77.59 })).toBe(true);
    expect(discoveryUsesArea({ lat: 12.97 })).toBe(false);
    expect(discoveryUsesArea({})).toBe(false);
    expect(distanceBandOrderLimit(5)).toBe(2);
    expect(distanceBandOrderLimit(200)).toBe(5);
    expect(
      locationSummary({ source: null, cityLabel: null, areaLabel: null, discoveryEnabled: false }),
    ).toBe("Location discovery is off");
    expect(
      locationSummary({
        source: "global",
        cityLabel: "Pune",
        areaLabel: "Pune",
        discoveryEnabled: true,
      }),
    ).toContain("Global");
    expect(
      locationSummary({
        source: "manual",
        cityLabel: "Pune",
        areaLabel: "Pune",
        discoveryEnabled: true,
      }),
    ).toBe("Pune");
  });
});

describe("discovery query validation", () => {
  it("applies safe defaults", () => {
    const parsed = discoveryQuerySchema.parse({});
    expect(parsed).toMatchObject({
      kind: "all",
      date: "any",
      onlineOnly: false,
      limit: 10,
    });
    expect(parsed.lat).toBeUndefined();
    expect(parsed.lng).toBeUndefined();
    expect(parsed.category).toBeUndefined();
    expect(parsed.mode).toBeUndefined();
  });

  it("requires both lat and lng and bounds them", () => {
    expect(discoveryQuerySchema.safeParse({ lat: 12.97 }).success).toBe(false);
    expect(discoveryQuerySchema.safeParse({ lng: 77.59 }).success).toBe(false);
    expect(discoveryQuerySchema.safeParse({ lat: 12.97, lng: 77.59 }).success).toBe(true);
    expect(discoveryQuerySchema.safeParse({ lat: 91, lng: 0 }).success).toBe(false);
    expect(discoveryQuerySchema.safeParse({ lat: 0, lng: -181 }).success).toBe(false);
    expect(discoveryQuerySchema.safeParse({ lat: "", lng: "" }).success).toBe(true);
  });

  it("whitelists enums and normalizes 'all'/'any' to undefined", () => {
    expect(discoveryQuerySchema.parse({ category: "all" }).category).toBeUndefined();
    expect(discoveryQuerySchema.parse({ mode: "any" }).mode).toBeUndefined();
    expect(discoveryQuerySchema.safeParse({ category: "NotARealCategory" }).success).toBe(false);
    expect(discoveryQuerySchema.safeParse({ mode: "teleport" }).success).toBe(false);
    expect(discoveryQuerySchema.safeParse({ kind: "people" }).success).toBe(false);
    const parsed = discoveryQuerySchema.parse({
      kind: "activities",
      category: "Technology",
      mode: "hybrid",
      date: "weekend",
      accessibility: "step_free,captions",
      q: "  clean air  ",
      onlineOnly: "true",
      limit: "20",
      radiusKm: "50",
    });
    expect(parsed).toMatchObject({
      kind: "activities",
      category: "Technology",
      mode: "hybrid",
      date: "weekend",
      accessibility: "step_free,captions",
      q: "clean air",
      onlineOnly: true,
      limit: 20,
      radiusKm: 50,
    });
  });

  it("caps page size and rejects oversized limits", () => {
    expect(discoveryQuerySchema.parse({ limit: "1" }).limit).toBe(1);
    expect(discoveryQuerySchema.safeParse({ limit: "0" }).success).toBe(false);
    expect(discoveryQuerySchema.safeParse({ limit: "21" }).success).toBe(false);
    expect(discoveryQuerySchema.safeParse({ limit: "1.5" }).success).toBe(false);
  });

  it("coerces onlineOnly booleans from query strings", () => {
    expect(discoveryQuerySchema.parse({ onlineOnly: "1" }).onlineOnly).toBe(true);
    expect(discoveryQuerySchema.parse({ onlineOnly: "0" }).onlineOnly).toBe(false);
    expect(discoveryQuerySchema.parse({ onlineOnly: "false" }).onlineOnly).toBe(false);
    expect(discoveryQuerySchema.safeParse({ onlineOnly: "maybe" }).success).toBe(false);
  });

  it("validates accessibility filter lists", () => {
    expect(accessibilityFilterSchema.parse(["step_free", "captions"])).toEqual([
      "step_free",
      "captions",
    ]);
    expect(accessibilityFilterSchema.safeParse(["not_real"]).success).toBe(false);
  });
});

describe("location action and saved place schemas", () => {
  it("accepts set_city and uppercases country codes", () => {
    const parsed = locationActionSchema.parse({
      action: "set_city",
      label: "Pune, India",
      areaLabel: "Pune",
      countryCode: "in",
      lat: 18.52,
      lng: 73.86,
    });
    expect(parsed).toMatchObject({ action: "set_city", countryCode: "IN" });
    expect(
      locationActionSchema.safeParse({
        action: "set_city",
        label: "Nowhere",
        countryCode: "IND",
        lat: 0,
        lng: 0,
      }).success,
    ).toBe(false);
    expect(
      locationActionSchema.safeParse({ action: "set_city", label: "X", lat: 0, lng: 0 }).success,
    ).toBe(false);
  });

  it("validates one-shot, global, toggle and people actions", () => {
    expect(
      locationActionSchema.parse({ action: "use_once", lat: 12.97, lng: 77.59 }),
    ).toMatchObject({
      action: "use_once",
    });
    expect(locationActionSchema.safeParse({ action: "use_once", lat: 12.97 }).success).toBe(false);
    for (const action of ["disable", "enable", "clear", "global"] as const) {
      expect(locationActionSchema.safeParse({ action }).success).toBe(true);
    }
    expect(locationActionSchema.safeParse({ action: "people_opt_in", optIn: true }).success).toBe(
      true,
    );
    expect(locationActionSchema.safeParse({ action: "people_opt_in" }).success).toBe(false);
    expect(locationActionSchema.safeParse({ action: "track_forever" }).success).toBe(false);
  });

  it("validates saved places", () => {
    const parsed = savedPlaceInputSchema.parse({
      label: "Home city",
      areaLabel: "Pune",
      countryCode: "in",
      lat: 18.52,
      lng: 73.86,
    });
    expect(parsed).toMatchObject({ label: "Home city", countryCode: "IN" });
    expect(savedPlaceInputSchema.safeParse({ label: "H", lat: 0, lng: 0 }).success).toBe(false);
    expect(savedPlaceInputSchema.safeParse({ label: "Home", lat: 100, lng: 0 }).success).toBe(
      false,
    );
  });
});

// Pure discovery policy: radius bounds, filters and the people-layer gate.
// No DB, no network.

import { DEFAULT_RADIUS_KM, MAX_RADIUS_KM, boundingBox, type CoarsePoint } from "@/lib/maps/geo";

export const MIN_RADIUS_KM = 2;
export const RADIUS_STEPS_KM = [5, 10, 25, 50, 100, 200] as const;

export const DISCOVERY_KINDS = ["all", "zones", "activities", "quests"] as const;
export type DiscoveryKind = (typeof DISCOVERY_KINDS)[number];

export const DISCOVERY_MODES = ["online", "offline", "hybrid"] as const;
export type DiscoveryMode = (typeof DISCOVERY_MODES)[number];

export const DATE_FILTERS = ["any", "today", "weekend", "next_7_days", "next_30_days"] as const;
export type DateFilter = (typeof DATE_FILTERS)[number];

export const DATE_FILTER_LABELS: Record<DateFilter, string> = {
  any: "Any date",
  today: "Today",
  weekend: "This weekend",
  next_7_days: "Next 7 days",
  next_30_days: "Next 30 days",
};

export const DISCOVERY_MODE_LABELS: Record<DiscoveryMode, string> = {
  online: "Online",
  offline: "In person",
  hybrid: "Hybrid",
};

export const LOCATION_SOURCES = ["manual", "device", "global"] as const;
export type LocationSource = (typeof LOCATION_SOURCES)[number];

/** Radius is always bounded so a client cannot request the whole world. */
export function clampRadius(km: number | null | undefined): number {
  if (km === null || km === undefined || !Number.isFinite(km)) return DEFAULT_RADIUS_KM;
  return Math.min(MAX_RADIUS_KM, Math.max(MIN_RADIUS_KM, Math.round(km)));
}

export interface BoundedArea {
  point: CoarsePoint;
  radiusKm: number;
  box: { minLat: number; maxLat: number; minLng: number; maxLng: number };
}

export function buildBoundedArea(
  point: CoarsePoint,
  radiusKm: number | null | undefined,
): BoundedArea {
  const radius = clampRadius(radiusKm);
  return { point, radiusKm: radius, box: boundingBox(point, radius) };
}

/** A lng box that wraps the antimeridian is not supported by simple BETWEEN; keep it clamped. */
export function boxIsUsable(box: BoundedArea["box"]): boolean {
  return box.minLng <= box.maxLng && box.minLat <= box.maxLat;
}

/**
 * People layer is off unless the deployment flag is enabled AND the viewer has
 * explicitly opted in. Both conditions are checked server-side.
 */
export function canUsePeopleLayer(input: {
  flagEnabled: boolean;
  viewerOptIn: boolean;
  discoveryEnabled: boolean;
}): boolean {
  return (
    input.flagEnabled === true && input.viewerOptIn === true && input.discoveryEnabled === true
  );
}

/** Global (no-location) discovery is only for public online/global items. */
export function discoveryUsesArea(input: { lat?: number; lng?: number }): boolean {
  return (
    typeof input.lat === "number" &&
    typeof input.lng === "number" &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng)
  );
}

export function distanceBandOrderLimit(radiusKm: number): number {
  const radius = clampRadius(radiusKm);
  if (radius < 2) return 0;
  if (radius < 5) return 1;
  if (radius < 10) return 2;
  if (radius < 25) return 3;
  if (radius < 50) return 4;
  return 5;
}

/** Human label for where discovery is currently anchored. */
export function locationSummary(input: {
  source: LocationSource | null;
  cityLabel: string | null;
  areaLabel: string | null;
  discoveryEnabled: boolean;
}): string {
  if (!input.discoveryEnabled) return "Location discovery is off";
  if (input.source === "global" || !input.cityLabel) return "Global (online and global Zones)";
  return input.cityLabel;
}

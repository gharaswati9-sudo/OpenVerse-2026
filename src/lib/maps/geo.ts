// Pure geospatial helpers. No database or network access.
// Coarse coordinates are rounded to 2 decimal degrees (about 1.1 km) everywhere.

export const COARSE_DECIMALS = 2;
export const MAX_RADIUS_KM = 200;
export const DEFAULT_RADIUS_KM = 25;

export function roundCoarse(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError("Invalid coordinate");
  }
  const factor = 10 ** COARSE_DECIMALS;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export interface CoarsePoint {
  lat: number;
  lng: number;
}

export function normalizeCoarsePoint(lat: number, lng: number): CoarsePoint {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new RangeError("Coordinates must be numbers");
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new RangeError("Coordinates out of range");
  }
  return { lat: roundCoarse(lat), lng: roundCoarse(lng) };
}

export function haversineKm(a: CoarsePoint, b: CoarsePoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const DISTANCE_BANDS = [
  { key: "under_2km", label: "Under 2 km", maxKm: 2, order: 0 },
  { key: "2_5km", label: "2–5 km", maxKm: 5, order: 1 },
  { key: "5_10km", label: "5–10 km", maxKm: 10, order: 2 },
  { key: "10_25km", label: "10–25 km", maxKm: 25, order: 3 },
  { key: "25_50km", label: "25–50 km", maxKm: 50, order: 4 },
  { key: "50_plus_km", label: "50 km+", maxKm: Number.POSITIVE_INFINITY, order: 5 },
] as const;

export type DistanceBandKey = (typeof DISTANCE_BANDS)[number]["key"];

export interface DistanceBandInfo {
  key: DistanceBandKey;
  label: string;
  order: number;
}

export function bandForOrder(order: number): DistanceBandInfo {
  const band = DISTANCE_BANDS.find((item) => item.order === order) ?? DISTANCE_BANDS[0];
  return { key: band.key, label: band.label, order: band.order };
}

export function bandForKm(km: number): DistanceBandInfo {
  const safe = Number.isFinite(km) && km > 0 ? km : 0;
  const band =
    DISTANCE_BANDS.find((item) => safe < item.maxKm) ?? DISTANCE_BANDS[DISTANCE_BANDS.length - 1];
  return { key: band.key, label: band.label, order: band.order };
}

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export function boundingBox(point: CoarsePoint, radiusKm: number): BoundingBox {
  const radius = Math.min(Math.max(radiusKm, 0.1), MAX_RADIUS_KM);
  const latDelta = radius / 110.574;
  const cosLat = Math.max(0.01, Math.cos((point.lat * Math.PI) / 180));
  const lngDelta = Math.min(180, radius / (111.32 * cosLat));
  return {
    minLat: Math.max(-90, Math.round((point.lat - latDelta) * 100) / 100),
    maxLat: Math.min(90, Math.round((point.lat + latDelta) * 100) / 100),
    minLng: Math.max(-180, Math.round((point.lng - lngDelta) * 100) / 100),
    maxLng: Math.min(180, Math.round((point.lng + lngDelta) * 100) / 100),
  };
}

const GEOHASH_ALPHABET = "0123456789bcdefghjkmnpqrstuvwxyz";

/** Standard geohash encoder. We only use short prefixes (<= 5 chars, about 5 km cells). */
export function encodeGeohash(lat: number, lng: number, length = 5): string {
  const safeLength = Math.min(Math.max(Math.trunc(length), 1), 5);
  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;
  let hash = "";
  let even = true;
  let bit = 0;
  let ch = 0;
  while (hash.length < safeLength) {
    if (even) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) {
        ch = (ch << 1) + 1;
        lngMin = mid;
      } else {
        ch <<= 1;
        lngMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) {
        ch = (ch << 1) + 1;
        latMin = mid;
      } else {
        ch <<= 1;
        latMax = mid;
      }
    }
    even = !even;
    if (++bit === 5) {
      hash += GEOHASH_ALPHABET[ch];
      bit = 0;
      ch = 0;
    }
  }
  return hash;
}

export const GEOHASH_PATTERN = /^[0123456789bcdefghjkmnpqrstuvwxyz]{1,5}$/;

/** Round any number to at most 2 decimals for coarse public map pins. */
export function coarseForDisplay(value: number): number {
  return roundCoarse(value);
}

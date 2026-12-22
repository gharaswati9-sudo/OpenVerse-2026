import "server-only";
import { env } from "@/lib/env";
import { normalizeCoarsePoint } from "@/lib/maps/geo";

export interface ExternalGeocodeResult {
  label: string;
  areaLabel: string;
  countryCode: string | null;
  latCoarse: number;
  lngCoarse: number;
  provider: string;
}

const GEOAPIFY_TIMEOUT_MS = 4500;

function cleanLabel(value: unknown, max = 80): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

function pickFirstString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = cleanLabel(record[key]);
    if (value) return value;
  }
  return "";
}

/**
 * Geoapify forward geocoding adapter with a short timeout. Coordinates are
 * rounded to coarse precision before they leave this function. Returns null on
 * missing key, timeout or provider error so callers can fall back to built-in
 * cities or manual selection.
 */
export async function geocodeWithProvider(query: string): Promise<ExternalGeocodeResult | null> {
  if (!env.GEOCODING_API_KEY) return null;
  const provider = env.GEOCODING_PROVIDER.trim().toLowerCase() || "geoapify";
  if (provider !== "geoapify") return null;
  const url = new URL("https://api.geoapify.com/v1/geocode/search");
  url.searchParams.set("text", query);
  url.searchParams.set("limit", "3");
  url.searchParams.set("format", "json");
  url.searchParams.set("apiKey", env.GEOCODING_API_KEY);
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(GEOAPIFY_TIMEOUT_MS),
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { results?: Array<Record<string, unknown>> };
    const first = payload.results?.[0];
    if (!first) return null;
    const lat = Number(first.lat);
    const lng = Number(first.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const coarse = normalizeCoarsePoint(lat, lng);
    const areaLabel =
      pickFirstString(first, ["city", "suburb", "district", "county", "state"]) ||
      cleanLabel(first.name) ||
      "Area";
    const label = cleanLabel(first.formatted) || areaLabel;
    const country = cleanLabel(first.country_code, 2).toUpperCase();
    return {
      label,
      areaLabel,
      countryCode: /^[A-Z]{2}$/.test(country) ? country : null,
      latCoarse: coarse.lat,
      lngCoarse: coarse.lng,
      provider: "geoapify",
    };
  } catch {
    return null;
  }
}

/** Reverse geocodes a coarse point. The input is already rounded to 2 decimals. */
export async function reverseGeocodeCoarse(
  latCoarse: number,
  lngCoarse: number,
): Promise<string | null> {
  if (!env.GEOCODING_API_KEY) return null;
  const provider = env.GEOCODING_PROVIDER.trim().toLowerCase() || "geoapify";
  if (provider !== "geoapify") return null;
  const url = new URL("https://api.geoapify.com/v1/geocode/reverse");
  url.searchParams.set("lat", String(latCoarse));
  url.searchParams.set("lon", String(lngCoarse));
  url.searchParams.set("limit", "1");
  url.searchParams.set("format", "json");
  url.searchParams.set("apiKey", env.GEOCODING_API_KEY);
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(GEOAPIFY_TIMEOUT_MS),
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { results?: Array<Record<string, unknown>> };
    const first = payload.results?.[0];
    if (!first) return null;
    const areaLabel = pickFirstString(first, ["city", "suburb", "district", "county", "state"]);
    const label = cleanLabel(first.formatted) || areaLabel;
    return label || null;
  } catch {
    return null;
  }
}

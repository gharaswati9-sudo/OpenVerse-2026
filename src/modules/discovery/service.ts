import "server-only";
import { env } from "@/lib/env";
import { AppError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { cursorUuid, decodeCursor, encodeCursor } from "@/lib/cursor";
import {
  bandForKm,
  bandForOrder,
  encodeGeohash,
  normalizeCoarsePoint,
  type CoarsePoint,
} from "@/lib/maps/geo";
import { searchBuiltInCities, nearestBuiltInCity } from "@/lib/maps/cities";
import { geocodeWithProvider, reverseGeocodeCoarse } from "@/lib/maps/geocoding";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit/policy";
import { activitySummaryFromRow } from "@/modules/activities/service";
import {
  buildBoundedArea,
  canUsePeopleLayer,
  clampRadius,
  locationSummary,
  type DateFilter,
} from "@/modules/discovery/policy";
import * as repository from "@/modules/discovery/repository";
import type {
  ActivityDiscoveryFilters,
  LocationPreferenceRecord,
  ZoneDiscoveryFilters,
} from "@/modules/discovery/repository";
import {
  discoveryQuerySchema,
  locationActionSchema,
  locationSearchQuerySchema,
  savedPlaceInputSchema,
  setCityInputSchema,
} from "@/modules/discovery/schema";
import type {
  DiscoveryActivityItem,
  DiscoveryMapPoints,
  DiscoveryPageData,
  DiscoveryQuestItem,
  DiscoveryResult,
  DiscoveryZoneItem,
  LocationSearchResult,
  LocationView,
  PeopleLayerItem,
  SavedPlaceView,
} from "@/modules/discovery/types";
import { normalizeCategory } from "@/modules/zones/policy";
import * as zonesRepository from "@/modules/zones/repository";
import { toZoneSummary } from "@/modules/zones/service";
import { ACCESSIBILITY_KEYS } from "@/modules/activities/policy";
import { isUniqueViolation } from "@/modules/shared/events";
import { toQuestSummary } from "@/modules/quests/service/mappers";
import type { QuestRow } from "@/modules/quests/repository";

const GEOCODE_TTL_DAYS = 30;

function invalidInput(error: {
  flatten: () => { fieldErrors: Record<string, string[]> };
}): AppError {
  return new AppError(
    "INVALID_INPUT",
    "Check the highlighted fields.",
    422,
    error.flatten().fieldErrors,
  );
}

async function enforceRateLimit(key: string, policy: { limit: number; windowSeconds: number }) {
  const result = await consumeRateLimit(key, policy.limit, policy.windowSeconds);
  if (!result.allowed) throw new RateLimitedError(result.retryAfterSeconds);
}

export function peopleRadarFlagEnabled(): boolean {
  return env.FEATURE_PEOPLE_RADAR === true;
}

function toLocationView(pref: LocationPreferenceRecord): LocationView {
  const flag = peopleRadarFlagEnabled();
  return {
    discoveryEnabled: pref.discoveryEnabled,
    // Report effective opt-in only when the deployment flag allows the layer.
    peopleRadarOptIn: flag ? pref.peopleRadarOptIn : false,
    peopleRadarAvailable: flag,
    source: pref.source,
    cityLabel: pref.cityLabel,
    areaLabel: pref.areaLabel,
    countryCode: pref.countryCode,
    latCoarse: pref.latCoarse,
    lngCoarse: pref.lngCoarse,
    updatedAt: pref.updatedAt,
  };
}

export async function getLocationView(userId: string): Promise<LocationView> {
  return toLocationView(await repository.getLocationPreference(userId));
}

// ---------------------------------------------------------------------------
// Location search (cache -> Geoapify with timeout -> built-in city fallback)
// ---------------------------------------------------------------------------

function normalizeSearchKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 80);
}

function builtinToResult(city: {
  label: string;
  areaLabel: string;
  countryCode: string;
  lat: number;
  lng: number;
}): LocationSearchResult {
  const coarse = normalizeCoarsePoint(city.lat, city.lng);
  return {
    label: city.label,
    areaLabel: city.areaLabel,
    countryCode: city.countryCode,
    latCoarse: coarse.lat,
    lngCoarse: coarse.lng,
    origin: "builtin",
  };
}

export async function searchLocations(
  userId: string,
  rawQuery: unknown,
): Promise<LocationSearchResult[]> {
  const parsed = locationSearchQuerySchema.safeParse(rawQuery);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`geocode:search:${userId}`, RATE_LIMIT_POLICIES.geocodingSearch);
  const key = normalizeSearchKey(parsed.data.q);
  const builtin = searchBuiltInCities(parsed.data.q, 5).map(builtinToResult);

  const cached = await repository.findGeocodeCache(key);
  if (cached) {
    const fromCache: LocationSearchResult = {
      label: cached.label,
      areaLabel: cached.areaLabel ?? cached.label,
      countryCode: cached.countryCode,
      latCoarse: cached.latCoarse,
      lngCoarse: cached.lngCoarse,
      origin: "cache",
    };
    return [fromCache, ...builtin.filter((item) => item.label !== fromCache.label)].slice(0, 6);
  }

  const external = await geocodeWithProvider(parsed.data.q);
  if (external) {
    try {
      await repository.upsertGeocodeCache({
        queryKey: key,
        label: external.label,
        areaLabel: external.areaLabel,
        countryCode: external.countryCode,
        latCoarse: external.latCoarse,
        lngCoarse: external.lngCoarse,
        provider: external.provider,
        ttlDays: GEOCODE_TTL_DAYS,
      });
    } catch {
      // Cache write failure must never block a search that already succeeded.
    }
    const fromProvider: LocationSearchResult = {
      label: external.label,
      areaLabel: external.areaLabel,
      countryCode: external.countryCode,
      latCoarse: external.latCoarse,
      lngCoarse: external.lngCoarse,
      origin: "geoapify",
    };
    return [fromProvider, ...builtin.filter((item) => item.label !== fromProvider.label)].slice(
      0,
      6,
    );
  }
  return builtin;
}

// ---------------------------------------------------------------------------
// Location preferences
// ---------------------------------------------------------------------------

export interface LocationUpdateResult {
  location: LocationView;
  savedPlaces: SavedPlaceView[];
}

export async function updateLocation(userId: string, rawInput: unknown): Promise<LocationView> {
  const parsed = locationActionSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`location:update:${userId}`, RATE_LIMIT_POLICIES.locationUpdate);
  const input = parsed.data;

  switch (input.action) {
    case "set_city": {
      const city = setCityInputSchema.safeParse(input);
      if (!city.success) throw invalidInput(city.error);
      const coarse = normalizeCoarsePoint(city.data.lat, city.data.lng);
      const pref = await repository.upsertLocationPreference(userId, {
        discoveryEnabled: true,
        source: "manual",
        cityLabel: city.data.label.slice(0, 80),
        areaLabel: (city.data.areaLabel ?? city.data.label).slice(0, 80),
        countryCode: city.data.countryCode ?? null,
        latCoarse: coarse.lat,
        lngCoarse: coarse.lng,
        geohash: encodeGeohash(coarse.lat, coarse.lng, 4),
      });
      return toLocationView(pref);
    }
    case "use_once": {
      // Device coordinates are rounded to coarse precision BEFORE storage; the
      // exact value is never written, logged or returned.
      const coarse = normalizeCoarsePoint(input.lat, input.lng);
      const nearest = nearestBuiltInCity(coarse.lat, coarse.lng, 80);
      let label: string | null = nearest ? nearest.label : null;
      let areaLabel: string | null = nearest ? nearest.areaLabel : null;
      const countryCode: string | null = nearest ? nearest.countryCode : null;
      if (!label) {
        const reverse = await reverseGeocodeCoarse(coarse.lat, coarse.lng);
        label = reverse ? reverse.slice(0, 80) : "Near your area";
        areaLabel = "Near your area";
      }
      const pref = await repository.upsertLocationPreference(userId, {
        discoveryEnabled: true,
        source: "device",
        cityLabel: label,
        areaLabel,
        countryCode,
        latCoarse: coarse.lat,
        lngCoarse: coarse.lng,
        geohash: encodeGeohash(coarse.lat, coarse.lng, 4),
      });
      return toLocationView(pref);
    }
    case "disable": {
      const pref = await repository.upsertLocationPreference(userId, { discoveryEnabled: false });
      return toLocationView(pref);
    }
    case "enable": {
      const pref = await repository.upsertLocationPreference(userId, { discoveryEnabled: true });
      return toLocationView(pref);
    }
    case "clear":
    case "global": {
      const pref = await repository.upsertLocationPreference(userId, {
        discoveryEnabled: true,
        source: null,
        cityLabel: null,
        areaLabel: null,
        countryCode: null,
        latCoarse: null,
        lngCoarse: null,
        geohash: null,
      });
      return toLocationView(pref);
    }
    case "people_opt_in": {
      if (!peopleRadarFlagEnabled()) {
        throw new AppError("FEATURE_DISABLED", "The people layer is not available.", 403);
      }
      const pref = await repository.upsertLocationPreference(userId, {
        peopleRadarOptIn: input.optIn,
      });
      return toLocationView(pref);
    }
  }
}

export async function listSavedPlaces(userId: string): Promise<SavedPlaceView[]> {
  return repository.listSavedPlaces(userId);
}

export async function addSavedPlace(userId: string, rawInput: unknown): Promise<SavedPlaceView[]> {
  const parsed = savedPlaceInputSchema.safeParse(rawInput);
  if (!parsed.success) throw invalidInput(parsed.error);
  await enforceRateLimit(`location:update:${userId}`, RATE_LIMIT_POLICIES.locationUpdate);
  const existing = await repository.listSavedPlaces(userId);
  if (existing.length >= 20) {
    throw new AppError(
      "SAVED_PLACES_LIMIT",
      "You can save up to 20 places. Remove one first.",
      409,
    );
  }
  const coarse = normalizeCoarsePoint(parsed.data.lat, parsed.data.lng);
  try {
    await repository.insertSavedPlace(userId, {
      label: parsed.data.label,
      areaLabel: parsed.data.areaLabel ?? parsed.data.label,
      countryCode: parsed.data.countryCode ?? null,
      latCoarse: coarse.lat,
      lngCoarse: coarse.lng,
      geohash: encodeGeohash(coarse.lat, coarse.lng, 4),
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        "SAVED_PLACE_DUPLICATE",
        "You already saved a place with that name.",
        409,
        {
          label: ["You already saved a place with that name."],
        },
      );
    }
    throw error;
  }
  return repository.listSavedPlaces(userId);
}

export async function removeSavedPlace(userId: string, placeId: string): Promise<SavedPlaceView[]> {
  const removed = await repository.deleteSavedPlace(userId, placeId);
  if (!removed) throw new NotFoundError("Saved place not found.");
  return repository.listSavedPlaces(userId);
}

// ---------------------------------------------------------------------------
// Date filters (UTC day boundaries; server-side, independent of client clock)
// ---------------------------------------------------------------------------

export function dateFilterToRange(
  filter: DateFilter,
  now: Date = new Date(),
): { startAfter?: string; startBefore?: string } {
  if (filter === "any") return {};
  if (filter === "today") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    return { startAfter: start.toISOString(), startBefore: end.toISOString() };
  }
  if (filter === "weekend") {
    const day = now.getUTCDay(); // 0 Sun .. 6 Sat
    const daysUntilSaturday = (6 - day + 7) % 7;
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysUntilSaturday),
    );
    const end = new Date(start.getTime() + 2 * 24 * 60 * 60 * 1000);
    return { startAfter: start.toISOString(), startBefore: end.toISOString() };
  }
  const days = filter === "next_7_days" ? 7 : 30;
  const start = now;
  const end = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return { startAfter: start.toISOString(), startBefore: end.toISOString() };
}

function parseAccessibility(raw: string | undefined): string[] {
  if (!raw) return [];
  const allowed = new Set<string>(ACCESSIBILITY_KEYS);
  const list = raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => allowed.has(item));
  return Array.from(new Set(list)).slice(0, 7);
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

export interface ResolvedAnchor {
  mode: "area" | "global";
  point: CoarsePoint | null;
  radiusKm: number;
  label: string;
  areaLabel: string | null;
  source: LocationPreferenceRecord["source"];
  box: { minLat: number; maxLat: number; minLng: number; maxLng: number } | null;
}

function resolveAnchor(
  pref: LocationPreferenceRecord,
  query: { lat?: number; lng?: number; radiusKm?: number },
): ResolvedAnchor {
  const radiusKm = clampRadius(query.radiusKm);
  if (query.lat !== undefined && query.lng !== undefined) {
    const point = normalizeCoarsePoint(query.lat, query.lng);
    const area = buildBoundedArea(point, radiusKm);
    return {
      mode: "area",
      point: area.point,
      radiusKm: area.radiusKm,
      label: "Selected area",
      areaLabel: null,
      source: "manual",
      box: area.box,
    };
  }
  if (pref.discoveryEnabled && pref.latCoarse !== null && pref.lngCoarse !== null) {
    const point = normalizeCoarsePoint(pref.latCoarse, pref.lngCoarse);
    const area = buildBoundedArea(point, radiusKm);
    return {
      mode: "area",
      point: area.point,
      radiusKm: area.radiusKm,
      label: locationSummary({
        source: pref.source,
        cityLabel: pref.cityLabel,
        areaLabel: pref.areaLabel,
        discoveryEnabled: true,
      }),
      areaLabel: pref.areaLabel,
      source: pref.source,
      box: area.box,
    };
  }
  return {
    mode: "global",
    point: null,
    radiusKm,
    label: pref.discoveryEnabled
      ? "Global (choose a city to see nearby results)"
      : "Location discovery is off",
    areaLabel: null,
    source: null,
    box: null,
  };
}

export interface DiscoveryOutcome {
  result: DiscoveryResult;
  pref: LocationPreferenceRecord;
}

function toDiscoveryQuest(
  row: QuestRow & {
    area_label: string | null;
    lat_coarse: string | number | null;
    lng_coarse: string | number | null;
  },
  distanceBand: DiscoveryQuestItem["distanceBand"],
): DiscoveryQuestItem {
  const lat = row.lat_coarse === null ? null : Number(row.lat_coarse);
  const lng = row.lng_coarse === null ? null : Number(row.lng_coarse);
  return {
    ...toQuestSummary(row),
    areaLabel: row.area_label,
    latCoarse: lat !== null && Number.isFinite(lat) ? lat : null,
    lngCoarse: lng !== null && Number.isFinite(lng) ? lng : null,
    distanceBand,
  };
}

async function runDiscovery(
  viewerId: string,
  pref: LocationPreferenceRecord,
  query: { lat?: number; lng?: number; radiusKm?: number },
  parsed: ReturnType<typeof discoveryQuerySchema.parse>,
): Promise<DiscoveryOutcome> {
  const anchor = resolveAnchor(pref, query);
  const limit = parsed.limit;
  const kind = parsed.kind;
  const accessibility = parseAccessibility(parsed.accessibility);
  const category = parsed.category ? normalizeCategory(parsed.category) : undefined;
  const dateRange = dateFilterToRange(parsed.date);
  const flags = canUsePeopleLayer({
    flagEnabled: peopleRadarFlagEnabled(),
    viewerOptIn: pref.peopleRadarOptIn,
    discoveryEnabled: pref.discoveryEnabled,
  });

  const wantsZones = kind === "all" || kind === "zones";
  const wantsActivities = kind === "all" || kind === "activities";
  const wantsQuests = kind === "all" || kind === "quests";

  const loadZones = async (): Promise<DiscoveryResult["zones"]> => {
    if (!wantsZones) return null;
    if (anchor.mode === "area" && anchor.point && anchor.box) {
      const decoded = decodeCursor(parsed.cursor);
      const cursor =
        decoded && typeof decoded.d === "number" && cursorUuid(decoded.id)
          ? { distanceKm: decoded.d, id: decoded.id as string }
          : null;
      const filters: ZoneDiscoveryFilters = {
        viewerId,
        point: anchor.point,
        radiusKm: anchor.radiusKm,
        box: anchor.box,
        category,
        q: parsed.q,
        cursor,
        limit: limit + 1,
      };
      const rows = await repository.discoverZonesNear(filters);
      const hasMore = rows.length > limit;
      const page = hasMore ? rows.slice(0, limit) : rows;
      const items: DiscoveryZoneItem[] = await Promise.all(
        page.map(async (row): Promise<DiscoveryZoneItem> => {
          const record = await zonesRepository.mapZoneRow(row);
          return {
            ...toZoneSummary(record),
            distanceBand: bandForKm(Number(row.distance_km)),
          };
        }),
      );
      const last = page[page.length - 1];
      return {
        items,
        nextCursor:
          hasMore && last ? encodeCursor({ d: Number(last.distance_km), id: last.id }) : null,
      };
    }
    const decoded = decodeCursor(parsed.cursor);
    const cursor =
      decoded && typeof decoded.c === "string" && cursorUuid(decoded.id)
        ? { createdAt: decoded.c, id: decoded.id as string }
        : null;
    const rows = await repository.discoverZonesGlobal({
      viewerId,
      category,
      q: parsed.q,
      cursor,
      limit: limit + 1,
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const items: DiscoveryZoneItem[] = await Promise.all(
      page.map(async (row): Promise<DiscoveryZoneItem> => {
        const record = await zonesRepository.mapZoneRow(row);
        return { ...toZoneSummary(record), distanceBand: null };
      }),
    );
    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        hasMore && last
          ? encodeCursor({ c: new Date(last.created_at).toISOString(), id: last.id })
          : null,
    };
  };

  const loadActivities = async (): Promise<DiscoveryResult["activities"]> => {
    if (!wantsActivities) return null;
    const onlineOnly = parsed.mode === "online";
    const useNear = anchor.mode === "area" && anchor.point && anchor.box && !onlineOnly;
    const decoded = decodeCursor(parsed.cursor);
    const filters: ActivityDiscoveryFilters = {
      viewerId,
      point: anchor.point,
      radiusKm: anchor.radiusKm,
      box: anchor.box,
      category,
      mode: parsed.mode,
      q: parsed.q,
      accessibility,
      ...dateRange,
      cursor: null,
      limit: limit + 1,
    };
    if (useNear && anchor.point && anchor.box) {
      filters.cursor =
        decoded && typeof decoded.d === "number" && cursorUuid(decoded.id)
          ? { distanceKm: decoded.d, id: decoded.id as string }
          : null;
      const rows = await repository.discoverActivitiesNear(filters);
      const hasMore = rows.length > limit;
      const page = hasMore ? rows.slice(0, limit) : rows;
      const items: DiscoveryActivityItem[] = page.map((row) => ({
        ...activitySummaryFromRow(row, viewerId),
        distanceBand: bandForOrder(Number(row.band_order ?? 0)),
      }));
      const last = page[page.length - 1];
      return {
        items,
        nextCursor:
          hasMore && last ? encodeCursor({ d: Number(last.distance_km), id: last.id }) : null,
      };
    }
    filters.cursor =
      decoded && typeof decoded.s === "string" && cursorUuid(decoded.id)
        ? { startAt: decoded.s, id: decoded.id as string }
        : null;
    const rows = onlineOnly
      ? await repository.discoverOnlineActivities(filters)
      : await repository.discoverActivitiesByTime(filters);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const items: DiscoveryActivityItem[] = page.map((row) => ({
      ...activitySummaryFromRow(row, viewerId),
      distanceBand: null,
    }));
    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        hasMore && last
          ? encodeCursor({ s: new Date(last.start_at).toISOString(), id: last.id })
          : null,
    };
  };

  const loadQuests = async (): Promise<DiscoveryResult["quests"]> => {
    if (!wantsQuests) return null;
    const filters: repository.QuestDiscoveryFilters = {
      viewerId,
      point: anchor.point,
      radiusKm: anchor.radiusKm,
      box: anchor.box,
      category,
      mode: parsed.mode,
      q: parsed.q,
      cursor: null,
      limit: limit + 1,
    };
    const decoded = decodeCursor(parsed.cursor);
    if (anchor.mode === "area" && anchor.point && anchor.box) {
      filters.cursor =
        decoded && typeof decoded.d === "number" && cursorUuid(decoded.id)
          ? { distanceKm: decoded.d, id: decoded.id as string }
          : null;
      const rows = await repository.discoverQuestsNear(filters);
      const hasMore = rows.length > limit;
      const page = hasMore ? rows.slice(0, limit) : rows;
      const items = page.map((row) =>
        toDiscoveryQuest(row, bandForOrder(Number(row.band_order ?? 0))),
      );
      const last = page[page.length - 1];
      return {
        items,
        nextCursor:
          hasMore && last ? encodeCursor({ d: Number(last.distance_km), id: last.id }) : null,
      };
    }
    filters.cursor =
      decoded && typeof decoded.s === "string" && cursorUuid(decoded.id)
        ? { startAt: decoded.s, id: decoded.id as string }
        : null;
    const rows = await repository.discoverQuestsGlobal(filters);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const items = page.map((row) => toDiscoveryQuest(row, null));
    const last = page[page.length - 1];
    return {
      items,
      nextCursor:
        hasMore && last
          ? encodeCursor({ s: new Date(last.submission_deadline).toISOString(), id: last.id })
          : null,
    };
  };

  const loadPeople = async (): Promise<PeopleLayerItem[] | null> => {
    if (!(flags && anchor.mode === "area" && anchor.point && anchor.box)) return null;
    const rows = await repository.discoverPeopleNear({
      viewerId,
      point: anchor.point,
      box: anchor.box,
      radiusKm: anchor.radiusKm,
      limit: 24,
    });
    return rows.map((row) => ({
      username: row.username ?? "",
      displayName: row.display_name ?? row.username ?? "Zonbify member",
      image: row.image,
      areaLabel: row.area_label ?? row.city_label,
      distanceBand: bandForOrder(row.band_order),
    }));
  };

  const [zonesResult, activitiesResult, questsResult, people] = await Promise.all([
    loadZones(),
    loadActivities(),
    loadQuests(),
    loadPeople(),
  ]);

  return {
    pref,
    result: {
      kind,
      anchor: {
        mode: anchor.mode,
        label: anchor.label,
        areaLabel: anchor.areaLabel,
        source: anchor.source,
        latCoarse: anchor.point?.lat ?? null,
        lngCoarse: anchor.point?.lng ?? null,
        radiusKm: anchor.radiusKm,
        bounds: anchor.box,
      },
      filters: {
        category: category ?? null,
        mode: parsed.mode ?? null,
        date: parsed.date,
        accessibility,
        q: parsed.q ?? null,
      },
      zones: zonesResult,
      activities: activitiesResult,
      quests: questsResult,
      people,
      peopleLayerEnabled: flags,
    },
  };
}

/**
 * Server-side discovery API. Explicit lat/lng override (ephemeral, coarse) let
 * the Radar test another city without changing saved preferences.
 */
export async function discover(viewerId: string, rawQuery: unknown): Promise<DiscoveryResult> {
  const parsed = discoveryQuerySchema.safeParse(rawQuery);
  if (!parsed.success) throw invalidInput(parsed.error);
  const [, pref] = await Promise.all([
    enforceRateLimit(`discovery:query:${viewerId}`, RATE_LIMIT_POLICIES.discoveryQuery),
    repository.getLocationPreference(viewerId),
  ]);
  const outcome = await runDiscovery(
    viewerId,
    pref,
    { lat: parsed.data.lat, lng: parsed.data.lng, radiusKm: parsed.data.radiusKm },
    parsed.data,
  );
  return outcome.result;
}

export async function getRadarMapPoints(viewerId: string): Promise<DiscoveryMapPoints> {
  const [zoneRows, activityRows, questRows] = await Promise.all([
    repository.listRadarMapZones(viewerId),
    repository.listRadarMapActivities(viewerId),
    repository.listRadarMapQuests(viewerId),
  ]);
  const zones: DiscoveryZoneItem[] = await Promise.all(
    zoneRows.map(async (row) => ({
      ...toZoneSummary(await zonesRepository.mapZoneRow(row)),
      distanceBand: null,
    })),
  );
  const activities: DiscoveryActivityItem[] = activityRows.map((row) => ({
    ...activitySummaryFromRow(row, viewerId),
    distanceBand: null,
  }));
  const quests: DiscoveryQuestItem[] = questRows.map((row) => toDiscoveryQuest(row, null));
  return { zones, activities, quests };
}

/** Server component load for /radar: location + saved places + first page. */
export async function getRadarPageData(
  viewerId: string,
  rawQuery: unknown,
): Promise<DiscoveryPageData> {
  const parsed = discoveryQuerySchema.safeParse(rawQuery);
  if (!parsed.success) throw invalidInput(parsed.error);
  const pref = await repository.getLocationPreference(viewerId);
  const [outcome, savedPlaces, mapPoints] = await Promise.all([
    runDiscovery(
      viewerId,
      pref,
      { lat: parsed.data.lat, lng: parsed.data.lng, radiusKm: parsed.data.radiusKm },
      parsed.data,
    ),
    repository.listSavedPlaces(viewerId),
    getRadarMapPoints(viewerId),
  ]);
  return {
    location: toLocationView(pref),
    savedPlaces: savedPlaces.map((place) => ({ ...place })),
    result: outcome.result,
    mapPoints,
  };
}

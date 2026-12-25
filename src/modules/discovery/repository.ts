import "server-only";
import { query } from "@/lib/db";
import type { ActivityFormat, VenueVisibility } from "@/modules/activities/policy";
import type { ActivityRow } from "@/modules/activities/repository";
import type { ZoneRow } from "@/modules/zones/repository";
import type { QuestRow } from "@/modules/quests/repository";
import type { ZoneJoinPolicy, ZoneRole, ZoneScope, ZoneVisibility } from "@/modules/zones/policy";
import type { LocationSource } from "@/modules/discovery/policy";

// ---------------------------------------------------------------------------
// User location preferences (coarse only; never exact device coordinates)
// ---------------------------------------------------------------------------

export interface LocationPreferenceRecord {
  discoveryEnabled: boolean;
  peopleRadarOptIn: boolean;
  source: LocationSource | null;
  cityLabel: string | null;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number | null;
  lngCoarse: number | null;
  geohash: string | null;
  updatedAt: string | null;
}

interface LocationPreferenceRow {
  discovery_enabled: boolean;
  people_radar_opt_in: boolean;
  source: LocationSource | null;
  city_label: string | null;
  area_label: string | null;
  country_code: string | null;
  lat_coarse: string | number | null;
  lng_coarse: string | number | null;
  geohash: string | null;
  updated_at: Date | string;
}

const DEFAULT_LOCATION_PREFERENCE: LocationPreferenceRecord = {
  discoveryEnabled: true,
  peopleRadarOptIn: false,
  source: null,
  cityLabel: null,
  areaLabel: null,
  countryCode: null,
  latCoarse: null,
  lngCoarse: null,
  geohash: null,
  updatedAt: null,
};

function toNumberOrNull(value: string | number | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toIso(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapPreference(row: LocationPreferenceRow): LocationPreferenceRecord {
  return {
    discoveryEnabled: row.discovery_enabled,
    peopleRadarOptIn: row.people_radar_opt_in,
    source: row.source,
    cityLabel: row.city_label,
    areaLabel: row.area_label,
    countryCode: row.country_code,
    latCoarse: toNumberOrNull(row.lat_coarse),
    lngCoarse: toNumberOrNull(row.lng_coarse),
    geohash: row.geohash,
    updatedAt: toIso(row.updated_at),
  };
}

export async function getLocationPreference(userId: string): Promise<LocationPreferenceRecord> {
  const result = await query<LocationPreferenceRow>(
    `SELECT discovery_enabled, people_radar_opt_in, source, city_label, area_label, country_code,
            lat_coarse, lng_coarse, geohash, updated_at
     FROM user_location_preferences WHERE user_id = $1`,
    [userId],
  );
  const row = result.rows[0];
  return row ? mapPreference(row) : { ...DEFAULT_LOCATION_PREFERENCE };
}

export interface LocationPreferenceUpdate {
  discoveryEnabled?: boolean;
  peopleRadarOptIn?: boolean;
  source?: LocationSource | null;
  cityLabel?: string | null;
  areaLabel?: string | null;
  countryCode?: string | null;
  latCoarse?: number | null;
  lngCoarse?: number | null;
  geohash?: string | null;
}

export async function upsertLocationPreference(
  userId: string,
  update: LocationPreferenceUpdate,
): Promise<LocationPreferenceRecord> {
  const current = await getLocationPreference(userId);
  const next = {
    discoveryEnabled: update.discoveryEnabled ?? current.discoveryEnabled,
    peopleRadarOptIn: update.peopleRadarOptIn ?? current.peopleRadarOptIn,
    source: update.source !== undefined ? update.source : current.source,
    cityLabel: update.cityLabel !== undefined ? update.cityLabel : current.cityLabel,
    areaLabel: update.areaLabel !== undefined ? update.areaLabel : current.areaLabel,
    countryCode: update.countryCode !== undefined ? update.countryCode : current.countryCode,
    latCoarse: update.latCoarse !== undefined ? update.latCoarse : current.latCoarse,
    lngCoarse: update.lngCoarse !== undefined ? update.lngCoarse : current.lngCoarse,
    geohash: update.geohash !== undefined ? update.geohash : current.geohash,
  };
  const result = await query<LocationPreferenceRow>(
    `INSERT INTO user_location_preferences
       (user_id, discovery_enabled, people_radar_opt_in, source, city_label, area_label, country_code,
        lat_coarse, lng_coarse, geohash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (user_id) DO UPDATE SET
       discovery_enabled = EXCLUDED.discovery_enabled,
       people_radar_opt_in = EXCLUDED.people_radar_opt_in,
       source = EXCLUDED.source,
       city_label = EXCLUDED.city_label,
       area_label = EXCLUDED.area_label,
       country_code = EXCLUDED.country_code,
       lat_coarse = EXCLUDED.lat_coarse,
       lng_coarse = EXCLUDED.lng_coarse,
       geohash = EXCLUDED.geohash,
       updated_at = now()
     RETURNING discovery_enabled, people_radar_opt_in, source, city_label, area_label, country_code,
               lat_coarse, lng_coarse, geohash, updated_at`,
    [
      userId,
      next.discoveryEnabled,
      next.peopleRadarOptIn,
      next.source,
      next.cityLabel,
      next.areaLabel,
      next.countryCode,
      next.latCoarse,
      next.lngCoarse,
      next.geohash,
    ],
  );
  const row = result.rows[0];
  return row ? mapPreference(row) : { ...DEFAULT_LOCATION_PREFERENCE };
}

// ---------------------------------------------------------------------------
// Geocode cache
// ---------------------------------------------------------------------------

export interface GeocodeCacheRecord {
  queryKey: string;
  label: string;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number;
  lngCoarse: number;
  provider: string;
  expiresAt: string;
}

export async function findGeocodeCache(queryKey: string): Promise<GeocodeCacheRecord | null> {
  const result = await query<{
    query_key: string;
    label: string;
    area_label: string | null;
    country_code: string | null;
    lat_coarse: string | number;
    lng_coarse: string | number;
    provider: string;
    expires_at: Date | string;
  }>(
    `SELECT query_key, label, area_label, country_code, lat_coarse, lng_coarse, provider, expires_at
     FROM geocode_cache WHERE query_key = $1 AND expires_at > now()`,
    [queryKey],
  );
  const row = result.rows[0];
  if (!row) return null;
  const latCoarse = toNumberOrNull(row.lat_coarse);
  const lngCoarse = toNumberOrNull(row.lng_coarse);
  if (latCoarse === null || lngCoarse === null) return null;
  return {
    queryKey: row.query_key,
    label: row.label,
    areaLabel: row.area_label,
    countryCode: row.country_code,
    latCoarse,
    lngCoarse,
    provider: row.provider,
    expiresAt: toIso(row.expires_at) ?? new Date(0).toISOString(),
  };
}

export async function upsertGeocodeCache(input: {
  queryKey: string;
  label: string;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number;
  lngCoarse: number;
  provider: string;
  ttlDays: number;
}): Promise<void> {
  await query(
    `INSERT INTO geocode_cache
       (query_key, label, area_label, country_code, lat_coarse, lng_coarse, provider, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now() + ($8::int * interval '1 day'))
     ON CONFLICT (query_key) DO UPDATE SET
       label = EXCLUDED.label, area_label = EXCLUDED.area_label, country_code = EXCLUDED.country_code,
       lat_coarse = EXCLUDED.lat_coarse, lng_coarse = EXCLUDED.lng_coarse, provider = EXCLUDED.provider,
       fetched_at = now(), expires_at = EXCLUDED.expires_at`,
    [
      input.queryKey,
      input.label,
      input.areaLabel,
      input.countryCode,
      input.latCoarse,
      input.lngCoarse,
      input.provider,
      input.ttlDays,
    ],
  );
}

// ---------------------------------------------------------------------------
// Saved places (coarse only)
// ---------------------------------------------------------------------------

export interface SavedPlaceRecord {
  id: string;
  label: string;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number;
  lngCoarse: number;
  createdAt: string;
}

export async function listSavedPlaces(userId: string): Promise<SavedPlaceRecord[]> {
  const result = await query<{
    id: string;
    label: string;
    area_label: string | null;
    country_code: string | null;
    lat_coarse: string | number;
    lng_coarse: string | number;
    created_at: Date | string;
  }>(
    `SELECT id, label, area_label, country_code, lat_coarse, lng_coarse, created_at
     FROM saved_places WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
    [userId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    label: row.label,
    areaLabel: row.area_label,
    countryCode: row.country_code,
    latCoarse: Number(row.lat_coarse),
    lngCoarse: Number(row.lng_coarse),
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
  }));
}

export async function insertSavedPlace(
  userId: string,
  input: {
    label: string;
    areaLabel: string | null;
    countryCode: string | null;
    latCoarse: number;
    lngCoarse: number;
    geohash: string;
  },
): Promise<SavedPlaceRecord> {
  const result = await query<{
    id: string;
    label: string;
    area_label: string | null;
    country_code: string | null;
    lat_coarse: string | number;
    lng_coarse: string | number;
    created_at: Date | string;
  }>(
    `INSERT INTO saved_places (user_id, label, area_label, country_code, lat_coarse, lng_coarse, geohash)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, label, area_label, country_code, lat_coarse, lng_coarse, created_at`,
    [
      userId,
      input.label,
      input.areaLabel,
      input.countryCode,
      input.latCoarse,
      input.lngCoarse,
      input.geohash,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Saved place insert returned no row");
  return {
    id: row.id,
    label: row.label,
    areaLabel: row.area_label,
    countryCode: row.country_code,
    latCoarse: Number(row.lat_coarse),
    lngCoarse: Number(row.lng_coarse),
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
  };
}

export async function deleteSavedPlace(userId: string, placeId: string): Promise<boolean> {
  const result = await query("DELETE FROM saved_places WHERE id = $1 AND user_id = $2", [
    placeId,
    userId,
  ]);
  return (result.rowCount ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Bounded discovery queries (pure PostgreSQL, coarse coords + B-tree box)
// ---------------------------------------------------------------------------

export interface ZoneDiscoveryRow extends ZoneRow {
  distance_km: string | number;
}

export interface ActivityDiscoveryRow extends ActivityRow {
  distance_km: string | number | null;
  band_order?: number | null;
}

export interface ZoneDiscoveryFilters {
  viewerId: string;
  point: { lat: number; lng: number } | null;
  radiusKm: number;
  box: { minLat: number; maxLat: number; minLng: number; maxLng: number } | null;
  category?: string;
  q?: string;
  cursor: { distanceKm: number; id: string } | { createdAt: string; id: string } | null;
  limit: number;
}

const ZONE_DISCOVERY_WHERE = `
  z.visibility = 'public' AND z.archived_at IS NULL AND z.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.blocker_id = $1 AND b.blocked_id = z.owner_id)
       OR (b.blocker_id = z.owner_id AND b.blocked_id = $1)
  )
  AND NOT EXISTS (
    SELECT 1 FROM mutes m
    WHERE m.user_id = $1
      AND ((m.target_type = 'zone' AND m.zone_id = z.id)
        OR (m.target_type = 'category' AND lower(m.category) = lower(z.category)))
  )
`;

const ZONE_DISCOVERY_COLUMNS = `
  z.id, z.name, z.slug, z.purpose, z.category, z.description, z.visibility, z.join_policy,
  z.scope, z.owner_id, z.member_permissions, z.safety_guidance, z.cover_asset_id,
  z.archived_at, z.archived_by, z.deleted_at, z.deleted_by, z.created_at, z.updated_at,
  u.username AS owner_username, u.display_name AS owner_display_name, u.image AS owner_image,
  ua.provider_public_id AS cover_public_id,
  (SELECT COUNT(*)::int FROM zone_members zmc WHERE zmc.zone_id = z.id) AS member_count,
  (SELECT COUNT(*)::int FROM activities ac
    WHERE ac.zone_id = z.id AND ac.status = 'published' AND ac.end_at > now()) AS upcoming_activity_count,
  zl.area_label, zl.country_code, zl.lat_coarse, zl.lng_coarse, zl.geohash, zl.is_online
`;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

/**
 * Zones near a coarse point. The bounding box uses the (lat_coarse, lng_coarse)
 * B-tree indexes; exact coarse distance filters inside the box and keyset
 * pagination uses (coarse distance, id). Never returns distance in km.
 */
export async function discoverZonesNear(
  filters: ZoneDiscoveryFilters,
): Promise<ZoneDiscoveryRow[]> {
  const point = filters.point;
  const box = filters.box;
  if (!point || !box) return [];
  const values: unknown[] = [
    filters.viewerId,
    point.lat,
    point.lng,
    box.minLat,
    box.maxLat,
    box.minLng,
    box.maxLng,
  ];
  const conditions: string[] = [ZONE_DISCOVERY_WHERE];
  if (filters.category) {
    values.push(filters.category);
    conditions.push(`z.category = $${values.length}`);
  }
  if (filters.q) {
    values.push(`%${escapeLike(filters.q)}%`);
    conditions.push(
      `(z.name ILIKE $${values.length} ESCAPE '\\' OR z.purpose ILIKE $${values.length} ESCAPE '\\' OR z.category ILIKE $${values.length} ESCAPE '\\')`,
    );
  }
  const outer: string[] = [];
  values.push(filters.radiusKm);
  const radiusParam = values.length;
  outer.push(`d.distance_km <= $${radiusParam}`);
  if (filters.cursor && "distanceKm" in filters.cursor) {
    values.push(filters.cursor.distanceKm, filters.cursor.id);
    outer.push(`(d.distance_km, d.id) > ($${values.length - 1}::numeric, $${values.length}::uuid)`);
  }
  values.push(filters.limit);
  const limitParam = values.length;
  const result = await query<ZoneDiscoveryRow>(
    `SELECT * FROM (
       SELECT ${ZONE_DISCOVERY_COLUMNS},
         ROUND(SQRT(
           POWER((zl.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
           POWER((zl.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)
         )::numeric, 2) AS distance_km
       FROM zones z
       JOIN users u ON u.id = z.owner_id
       JOIN zone_locations zl ON zl.zone_id = z.id
       LEFT JOIN uploaded_assets ua ON ua.id = z.cover_asset_id AND ua.status = 'completed'
       WHERE ${conditions.join(" AND ")}
         AND zl.is_online = false
         AND zl.lat_coarse BETWEEN $4 AND $5
         AND zl.lng_coarse BETWEEN $6 AND $7
     ) d
     WHERE ${outer.join(" AND ")}
     ORDER BY d.distance_km ASC, d.id ASC
     LIMIT $${limitParam}`,
    values,
  );
  return result.rows;
}

/** Global/public Zone listing without distance (online/global discovery and no-location view). */
export async function discoverZonesGlobal(filters: {
  viewerId: string;
  category?: string;
  q?: string;
  cursor: { createdAt: string; id: string } | null;
  limit: number;
  onlineOnly?: boolean;
}): Promise<ZoneRow[]> {
  const values: unknown[] = [filters.viewerId];
  const conditions: string[] = [ZONE_DISCOVERY_WHERE];
  if (filters.category) {
    values.push(filters.category);
    conditions.push(`z.category = $${values.length}`);
  }
  if (filters.q) {
    values.push(`%${escapeLike(filters.q)}%`);
    conditions.push(
      `(z.name ILIKE $${values.length} ESCAPE '\\' OR z.purpose ILIKE $${values.length} ESCAPE '\\' OR z.category ILIKE $${values.length} ESCAPE '\\')`,
    );
  }
  if (filters.onlineOnly) {
    conditions.push("(zl.is_online = true OR z.scope = 'global')");
  } else {
    // Global discovery covers Zones without a map pin (online or no location set).
    conditions.push("(zl.zone_id IS NULL OR zl.is_online = true OR z.scope = 'global')");
  }
  if (filters.cursor) {
    values.push(filters.cursor.createdAt, filters.cursor.id);
    conditions.push(
      `(z.created_at, z.id) < ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
    );
  }
  values.push(filters.limit);
  const result = await query<ZoneRow>(
    `SELECT ${ZONE_DISCOVERY_COLUMNS}
     FROM zones z
     JOIN users u ON u.id = z.owner_id
     LEFT JOIN zone_locations zl ON zl.zone_id = z.id
     LEFT JOIN uploaded_assets ua ON ua.id = z.cover_asset_id AND ua.status = 'completed'
     WHERE ${conditions.join(" AND ")}
     ORDER BY z.created_at DESC, z.id DESC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows;
}

/** Bounded set of public, coarse-located local Zones for the Radar map view. */
export async function listRadarMapZones(viewerId: string, limit = 200): Promise<ZoneRow[]> {
  const result = await query<ZoneRow>(
    `SELECT ${ZONE_DISCOVERY_COLUMNS}
     FROM zones z
     JOIN users u ON u.id = z.owner_id
     JOIN zone_locations zl ON zl.zone_id = z.id
     LEFT JOIN uploaded_assets ua ON ua.id = z.cover_asset_id AND ua.status = 'completed'
     WHERE ${ZONE_DISCOVERY_WHERE}
       AND zl.is_online = false
       AND zl.lat_coarse IS NOT NULL AND zl.lng_coarse IS NOT NULL
       AND z.scope <> 'global'
     ORDER BY z.created_at DESC, z.id DESC
     LIMIT $2`,
    [viewerId, Math.max(1, Math.min(limit, 500))],
  );
  return result.rows;
}

/** Bounded set of public, coarse-located local activities for the Radar map view. */
export async function listRadarMapActivities(
  viewerId: string,
  limit = 200,
): Promise<ActivityDiscoveryRow[]> {
  const result = await query<ActivityDiscoveryRow>(
    `SELECT ${ACTIVITY_DISCOVERY_COLUMNS}
     FROM activities a
     JOIN zones z ON z.id = a.zone_id
     JOIN users hu ON hu.id = a.created_by
     JOIN activity_locations al ON al.activity_id = a.id
     LEFT JOIN zone_members vm ON vm.zone_id = a.zone_id AND vm.user_id = $1
     WHERE ${ACTIVITY_DISCOVERY_WHERE}
       AND a.format <> 'online'
       AND al.lat_coarse IS NOT NULL AND al.lng_coarse IS NOT NULL
     ORDER BY a.start_at ASC, a.id ASC
     LIMIT $2`,
    [viewerId, Math.max(1, Math.min(limit, 500))],
  );
  return result.rows;
}

export interface ActivityDiscoveryFilters {
  viewerId: string;
  point: { lat: number; lng: number } | null;
  radiusKm: number;
  box: { minLat: number; maxLat: number; minLng: number; maxLng: number } | null;
  category?: string;
  mode?: "online" | "offline" | "hybrid";
  q?: string;
  accessibility?: string[];
  startAfter?: string;
  startBefore?: string;
  cursor: { distanceKm: number; id: string } | { startAt: string; id: string } | null;
  limit: number;
}

const ACTIVITY_DISCOVERY_COLUMNS = `
  a.id, a.zone_id, a.created_by, a.title, a.description, a.format, a.start_at, a.end_at,
  a.timezone, a.host_label, a.capacity, a.eligibility, a.category, a.accessibility,
  a.safety_notes, a.cancellation_policy, a.venue_visibility, a.status, a.cancelled_at,
  a.cancelled_by, a.cancel_reason, a.created_at, a.updated_at,
  al.area_label, al.country_code, al.lat_coarse, al.lng_coarse, al.geohash,
  NULL::text AS exact_venue_name, NULL::text AS exact_venue_address, NULL::text AS exact_venue_notes,
  NULL::text AS online_join_url,
  z.slug AS zone_slug, z.name AS zone_name, z.visibility AS zone_visibility,
  z.owner_id AS zone_owner_id, z.deleted_at AS zone_deleted_at, z.archived_at AS zone_archived_at,
  hu.username AS host_username, hu.display_name AS host_display_name, hu.image AS host_image,
  (SELECT COUNT(*)::int FROM activity_rsvps r WHERE r.activity_id = a.id AND r.status = 'going') AS going_count,
  vm.role AS viewer_zone_role,
  NULL::text AS viewer_rsvp
`;

const ACTIVITY_DISCOVERY_WHERE = `
  z.visibility = 'public' AND z.deleted_at IS NULL AND z.archived_at IS NULL
  AND a.status = 'published' AND a.end_at > now()
  AND NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.blocker_id = $1 AND (b.blocked_id = a.created_by OR b.blocked_id = z.owner_id))
       OR ((b.blocker_id = a.created_by OR b.blocker_id = z.owner_id) AND b.blocked_id = $1)
  )
  AND NOT EXISTS (
    SELECT 1 FROM mutes m
    WHERE m.user_id = $1
      AND ((m.target_type = 'zone' AND m.zone_id = z.id)
        OR (m.target_type = 'category' AND lower(m.category) = lower(a.category)))
  )
`;

function activityFilterConditions(
  filters: ActivityDiscoveryFilters,
  values: unknown[],
  includeLocationBox: boolean,
): string[] {
  const conditions: string[] = [ACTIVITY_DISCOVERY_WHERE];
  if (filters.category) {
    values.push(filters.category);
    conditions.push(`a.category = $${values.length}`);
  }
  if (filters.mode) {
    if (filters.mode === "online") conditions.push("a.format IN ('online', 'hybrid')");
    else if (filters.mode === "offline") conditions.push("a.format IN ('offline', 'hybrid')");
    else conditions.push("a.format = 'hybrid'");
  }
  if (filters.q) {
    values.push(`%${escapeLike(filters.q)}%`);
    conditions.push(
      `(a.title ILIKE $${values.length} ESCAPE '\\' OR a.description ILIKE $${values.length} ESCAPE '\\' OR z.name ILIKE $${values.length} ESCAPE '\\')`,
    );
  }
  if (filters.accessibility && filters.accessibility.length > 0) {
    values.push(filters.accessibility);
    conditions.push(`a.accessibility @> $${values.length}::text[]`);
  }
  if (filters.startAfter) {
    values.push(filters.startAfter);
    conditions.push(`a.start_at >= $${values.length}::timestamptz`);
  }
  if (filters.startBefore) {
    values.push(filters.startBefore);
    conditions.push(`a.start_at < $${values.length}::timestamptz`);
  }
  if (includeLocationBox) {
    // $2 lat, $3 lng, $4 minLat, $5 maxLat, $6 minLng, $7 maxLng
    conditions.push("al.lat_coarse BETWEEN $4 AND $5 AND al.lng_coarse BETWEEN $6 AND $7");
  }
  return conditions;
}

/** Activities near a coarse point, sorted by coarse distance then id (keyset cursor). */
export async function discoverActivitiesNear(
  filters: ActivityDiscoveryFilters,
): Promise<ActivityDiscoveryRow[]> {
  const point = filters.point;
  const box = filters.box;
  if (!point || !box) return [];
  const values: unknown[] = [
    filters.viewerId,
    point.lat,
    point.lng,
    box.minLat,
    box.maxLat,
    box.minLng,
    box.maxLng,
  ];
  const conditions = activityFilterConditions(filters, values, true);
  const outer: string[] = [];
  values.push(filters.radiusKm);
  outer.push(`d.distance_km <= $${values.length}::numeric`);
  if (filters.cursor && "distanceKm" in filters.cursor) {
    values.push(filters.cursor.distanceKm, filters.cursor.id);
    outer.push(`(d.distance_km, d.id) > ($${values.length - 1}::numeric, $${values.length}::uuid)`);
  }
  values.push(filters.limit);
  const result = await query<ActivityDiscoveryRow>(
    `SELECT * FROM (
       SELECT ${ACTIVITY_DISCOVERY_COLUMNS},
         ROUND(SQRT(
           POWER((al.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
           POWER((al.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)
         )::numeric, 2) AS distance_km,
         CASE
           WHEN SQRT(POWER((al.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                     POWER((al.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) < 2 THEN 0
           WHEN SQRT(POWER((al.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                     POWER((al.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) < 5 THEN 1
           WHEN SQRT(POWER((al.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                     POWER((al.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) < 10 THEN 2
           WHEN SQRT(POWER((al.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                     POWER((al.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) < 25 THEN 3
           WHEN SQRT(POWER((al.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                     POWER((al.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) < 50 THEN 4
           ELSE 5
         END AS band_order
       FROM activities a
       JOIN zones z ON z.id = a.zone_id
       JOIN users hu ON hu.id = a.created_by
       JOIN activity_locations al ON al.activity_id = a.id
       LEFT JOIN zone_members vm ON vm.zone_id = a.zone_id AND vm.user_id = $1
       WHERE ${conditions.join(" AND ")}
         AND al.lat_coarse IS NOT NULL AND al.lng_coarse IS NOT NULL
     ) d
     WHERE ${outer.join(" AND ")}
     ORDER BY d.distance_km ASC, d.id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows;
}

/**
 * Activities without distance: online search or global discovery (no location
 * chosen). Sorted by start time then id (keyset cursor).
 */
export async function discoverActivitiesByTime(
  filters: ActivityDiscoveryFilters,
): Promise<ActivityDiscoveryRow[]> {
  const values: unknown[] = [filters.viewerId];
  const conditions = activityFilterConditions(filters, values, false);
  if (filters.mode === "online" || filters.point === null) {
    // Online search or global: include online/hybrid and unlocated activities.
  }
  if (filters.cursor && "startAt" in filters.cursor) {
    values.push(filters.cursor.startAt, filters.cursor.id);
    conditions.push(
      `(a.start_at, a.id) > ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
    );
  }
  values.push(filters.limit);
  const result = await query<ActivityDiscoveryRow>(
    `SELECT ${ACTIVITY_DISCOVERY_COLUMNS}, NULL::numeric AS distance_km, NULL::int AS band_order
     FROM activities a
     JOIN zones z ON z.id = a.zone_id
     JOIN users hu ON hu.id = a.created_by
     LEFT JOIN activity_locations al ON al.activity_id = a.id
     LEFT JOIN zone_members vm ON vm.zone_id = a.zone_id AND vm.user_id = $1
     WHERE ${conditions.join(" AND ")}
     ORDER BY a.start_at ASC, a.id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows;
}

/** Online (or global) activities for a viewer with a selected area, when format is online only. */
export async function discoverOnlineActivities(
  filters: ActivityDiscoveryFilters,
): Promise<ActivityDiscoveryRow[]> {
  const values: unknown[] = [filters.viewerId];
  const conditions = activityFilterConditions(filters, values, false);
  conditions.push("a.format IN ('online', 'hybrid')");
  if (filters.cursor && "startAt" in filters.cursor) {
    values.push(filters.cursor.startAt, filters.cursor.id);
    conditions.push(
      `(a.start_at, a.id) > ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
    );
  }
  values.push(filters.limit);
  const result = await query<ActivityDiscoveryRow>(
    `SELECT ${ACTIVITY_DISCOVERY_COLUMNS}, NULL::numeric AS distance_km, NULL::int AS band_order
     FROM activities a
     JOIN zones z ON z.id = a.zone_id
     JOIN users hu ON hu.id = a.created_by
     LEFT JOIN activity_locations al ON al.activity_id = a.id
     LEFT JOIN zone_members vm ON vm.zone_id = a.zone_id AND vm.user_id = $1
     WHERE ${conditions.join(" AND ")}
     ORDER BY a.start_at ASC, a.id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows;
}

/**
 * Opt-in "people layer": only coarse member areas (city/area label + coarse
 * point), never exact coordinates and never the full user base. Gated by flag
 * and opt-in in the service; this query is bounded and returns opted-in members
 * in the same coarse box, one row per member, limited to 24.
 */
export interface PeopleLayerRow {
  user_id: string;
  username: string | null;
  display_name: string | null;
  image: string | null;
  area_label: string | null;
  city_label: string | null;
  lat_coarse: string | number;
  lng_coarse: string | number;
  band_order: number;
}

export async function discoverPeopleNear(params: {
  viewerId: string;
  point: { lat: number; lng: number };
  box: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  radiusKm: number;
  limit: number;
}): Promise<PeopleLayerRow[]> {
  const result = await query<PeopleLayerRow>(
    `SELECT * FROM (
       SELECT p.user_id, u.username, u.display_name, u.image, p.area_label, p.city_label,
              p.lat_coarse, p.lng_coarse,
              CASE
                WHEN SQRT(POWER((p.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                          POWER((p.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) < 2 THEN 0
                WHEN SQRT(POWER((p.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                          POWER((p.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) < 5 THEN 1
                WHEN SQRT(POWER((p.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                          POWER((p.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) < 10 THEN 2
                WHEN SQRT(POWER((p.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                          POWER((p.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) < 25 THEN 3
                ELSE 4
              END AS band_order,
              SQRT(POWER((p.lat_coarse::double precision - $2::double precision) * 111.0, 2) +
                   POWER((p.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2)) AS dist
       FROM user_location_preferences p
       JOIN users u ON u.id = p.user_id
       WHERE p.user_id <> $1
         AND p.discovery_enabled = true
         AND p.people_radar_opt_in = true
         AND p.source IN ('manual', 'device')
         AND p.lat_coarse IS NOT NULL AND p.lng_coarse IS NOT NULL
         AND p.lat_coarse BETWEEN $4 AND $5
         AND p.lng_coarse BETWEEN $6 AND $7
         AND u.onboarded_at IS NOT NULL
         AND u.username IS NOT NULL
         AND (u.discovery_restricted_until IS NULL OR u.discovery_restricted_until <= now())
         AND NOT EXISTS (
           SELECT 1 FROM blocks b
           WHERE (b.blocker_id = $1 AND b.blocked_id = p.user_id)
              OR (b.blocker_id = p.user_id AND b.blocked_id = $1)
         )
     ) d
     WHERE d.dist <= $8::double precision
     ORDER BY d.dist ASC, d.user_id ASC
     LIMIT $9`,
    [
      params.viewerId,
      params.point.lat,
      params.point.lng,
      params.box.minLat,
      params.box.maxLat,
      params.box.minLng,
      params.box.maxLng,
      params.radiusKm,
      params.limit,
    ],
  );
  return result.rows.map((row) => ({
    user_id: row.user_id,
    username: row.username,
    display_name: row.display_name,
    image: row.image,
    area_label: row.area_label,
    city_label: row.city_label,
    lat_coarse: Number(row.lat_coarse),
    lng_coarse: Number(row.lng_coarse),
    band_order: Number(row.band_order),
  }));
}

// ---------------------------------------------------------------------------
// Quests near a coarse point (located by their parent Zone's coarse area)
// ---------------------------------------------------------------------------

export interface QuestDiscoveryFilters {
  viewerId: string;
  point: { lat: number; lng: number } | null;
  radiusKm: number;
  box: { minLat: number; maxLat: number; minLng: number; maxLng: number } | null;
  category?: string;
  mode?: "online" | "offline" | "hybrid";
  q?: string;
  cursor: { distanceKm: number; id: string } | { startAt: string; id: string } | null;
  limit: number;
}

export interface QuestDiscoveryRow extends QuestRow {
  area_label: string | null;
  lat_coarse: string | number | null;
  lng_coarse: string | number | null;
  distance_km: string | number | null;
  band_order: number | null;
}

export interface QuestMapRow extends QuestRow {
  area_label: string | null;
  lat_coarse: string | number | null;
  lng_coarse: string | number | null;
}

const QUEST_DISCOVERY_COLUMNS = `
  q.id, q.zone_id, q.created_by, z.name AS zone_name, z.slug AS zone_slug,
  q.title, q.goal, q.brief, q.category, q.difficulty, q.format, q.mode, q.quest_type,
  q.status, q.capacity, q.submission_deadline, q.voting_deadline, q.rewards, q.created_at,
  zm.role AS viewer_role,
  EXISTS (
    SELECT 1 FROM quest_participants qp
    WHERE qp.quest_instance_id = q.id AND qp.user_id = $1 AND qp.status = 'joined'
  ) AS viewer_joined,
  (SELECT COUNT(*)::int FROM quest_participants qp
    WHERE qp.quest_instance_id = q.id AND qp.status = 'joined') AS participant_count,
  (SELECT COUNT(*)::int FROM quest_submissions qs
    WHERE qs.quest_instance_id = q.id AND qs.status NOT IN ('draft','withdrawn','hidden')) AS submission_count,
  zl.area_label, zl.lat_coarse, zl.lng_coarse
`;

const QUEST_DISCOVERY_WHERE = `
  z.deleted_at IS NULL AND z.archived_at IS NULL
  AND (z.visibility = 'public' OR zm.user_id IS NOT NULL)
  AND q.status IN ('scheduled', 'published', 'open', 'in_progress')
  AND q.submission_deadline > now()
  AND NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.blocker_id = $1 AND b.blocked_id IN (z.owner_id, q.created_by))
       OR (b.blocker_id IN (z.owner_id, q.created_by) AND b.blocked_id = $1)
  )
  AND NOT EXISTS (
    SELECT 1 FROM mutes m
    WHERE m.user_id = $1
      AND ((m.target_type = 'zone' AND m.zone_id = z.id)
        OR (m.target_type = 'category' AND lower(m.category) = lower(z.category)))
  )
`;

function questFilterConditions(
  filters: QuestDiscoveryFilters,
  values: unknown[],
  includeLocationBox: boolean,
): string[] {
  const conditions: string[] = [QUEST_DISCOVERY_WHERE];
  if (filters.category) {
    values.push(filters.category);
    conditions.push(`lower(q.category) = lower($${values.length})`);
  }
  if (filters.mode) {
    values.push(filters.mode);
    conditions.push(`q.mode = $${values.length}`);
  }
  if (filters.q) {
    values.push(`%${escapeLike(filters.q)}%`);
    conditions.push(
      `(q.title ILIKE $${values.length} ESCAPE '\' OR q.goal ILIKE $${values.length} ESCAPE '\' OR q.brief ILIKE $${values.length} ESCAPE '\' OR z.name ILIKE $${values.length} ESCAPE '\')`,
    );
  }
  if (includeLocationBox) {
    conditions.push("zl.lat_coarse BETWEEN $4 AND $5 AND zl.lng_coarse BETWEEN $6 AND $7");
  }
  return conditions;
}

/** Available quests whose Zone is near a coarse point, sorted by coarse distance. */
export async function discoverQuestsNear(
  filters: QuestDiscoveryFilters,
): Promise<QuestDiscoveryRow[]> {
  const point = filters.point;
  const box = filters.box;
  if (!point || !box) return [];
  const values: unknown[] = [
    filters.viewerId,
    point.lat,
    point.lng,
    box.minLat,
    box.maxLat,
    box.minLng,
    box.maxLng,
  ];
  const conditions = questFilterConditions(filters, values, true);
  const outer: string[] = [];
  values.push(filters.radiusKm);
  outer.push(`d.distance_km <= $${values.length}::numeric`);
  if (filters.cursor && "distanceKm" in filters.cursor) {
    values.push(filters.cursor.distanceKm, filters.cursor.id);
    outer.push(`(d.distance_km, d.id) > ($${values.length - 1}::numeric, $${values.length}::uuid)`);
  }
  values.push(filters.limit);
  const distance = `SQRT(POWER((zl.lat_coarse::double precision - $2::double precision) * 111.0, 2) + POWER((zl.lng_coarse::double precision - $3::double precision) * 111.0 * COS(RADIANS($2::double precision)), 2))`;
  const result = await query<QuestDiscoveryRow>(
    `SELECT * FROM (
       SELECT ${QUEST_DISCOVERY_COLUMNS},
         ROUND(${distance}::numeric, 2) AS distance_km,
         CASE
           WHEN ${distance} < 2 THEN 0
           WHEN ${distance} < 5 THEN 1
           WHEN ${distance} < 10 THEN 2
           WHEN ${distance} < 25 THEN 3
           WHEN ${distance} < 50 THEN 4
           ELSE 5
         END AS band_order
       FROM quest_instances q
       JOIN zones z ON z.id = q.zone_id
       JOIN zone_locations zl ON zl.zone_id = z.id
       LEFT JOIN zone_members zm ON zm.zone_id = z.id AND zm.user_id = $1
       WHERE ${conditions.join(" AND ")}
         AND zl.is_online = false
         AND zl.lat_coarse IS NOT NULL AND zl.lng_coarse IS NOT NULL
     ) d
     WHERE ${outer.join(" AND ")}
     ORDER BY d.distance_km ASC, d.id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows;
}

/** Available quests in online/global Zones or Zones without a map pin. */
export async function discoverQuestsGlobal(
  filters: QuestDiscoveryFilters,
): Promise<QuestDiscoveryRow[]> {
  const values: unknown[] = [filters.viewerId];
  const conditions = questFilterConditions(filters, values, false);
  conditions.push("(zl.zone_id IS NULL OR zl.is_online = true OR z.scope = 'global')");
  if (filters.cursor && "startAt" in filters.cursor) {
    values.push(filters.cursor.startAt, filters.cursor.id);
    conditions.push(
      `(q.submission_deadline, q.id) > ($${values.length - 1}::timestamptz, $${values.length}::uuid)`,
    );
  }
  values.push(filters.limit);
  const result = await query<QuestDiscoveryRow>(
    `SELECT ${QUEST_DISCOVERY_COLUMNS}, NULL::numeric AS distance_km, NULL::int AS band_order
     FROM quest_instances q
     JOIN zones z ON z.id = q.zone_id
     LEFT JOIN zone_locations zl ON zl.zone_id = z.id
     LEFT JOIN zone_members zm ON zm.zone_id = z.id AND zm.user_id = $1
     WHERE ${conditions.join(" AND ")}
     ORDER BY q.submission_deadline ASC, q.id ASC
     LIMIT $${values.length}`,
    values,
  );
  return result.rows;
}

/** Bounded set of publicly available, coarse-located quests for the Radar map. */
export async function listRadarMapQuests(viewerId: string, limit = 200): Promise<QuestMapRow[]> {
  const result = await query<QuestMapRow>(
    `SELECT ${QUEST_DISCOVERY_COLUMNS}
     FROM quest_instances q
     JOIN zones z ON z.id = q.zone_id
     JOIN zone_locations zl ON zl.zone_id = z.id
     LEFT JOIN zone_members zm ON zm.zone_id = z.id AND zm.user_id = $1
     WHERE ${QUEST_DISCOVERY_WHERE}
       AND z.visibility = 'public'
       AND zl.is_online = false
       AND zl.lat_coarse IS NOT NULL AND zl.lng_coarse IS NOT NULL
       AND z.scope <> 'global'
     ORDER BY q.submission_deadline ASC, q.id ASC
     LIMIT $2`,
    [viewerId, Math.max(1, Math.min(limit, 500))],
  );
  return result.rows;
}

export type {
  ActivityFormat,
  VenueVisibility,
  ZoneJoinPolicy,
  ZoneRole,
  ZoneScope,
  ZoneVisibility,
};

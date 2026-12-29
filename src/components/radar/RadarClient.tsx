"use client";
import { LoadingState } from "@/components/states/LoadingState";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Crosshair, LocateFixed, Map as MapIcon, Save, Search, Trash2 } from "lucide-react";
import { ActivityCard } from "@/components/activities/ActivityCard";
import { CityPicker, type CitySelection } from "@/components/maps/CityPicker";
import { ZoneCard } from "@/components/zones/ZoneCard";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { apiRequest, firstFieldError } from "@/lib/client-api";
import { formatUtcDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import {
  DATE_FILTERS,
  DATE_FILTER_LABELS,
  DISCOVERY_MODE_LABELS,
  DISCOVERY_MODES,
  RADIUS_STEPS_KM,
  type DateFilter,
  type DiscoveryKind,
  type DiscoveryMode,
} from "@/modules/discovery/policy";
import type {
  DiscoveryPageData,
  DiscoveryResult,
  LocationView,
  SavedPlaceView,
} from "@/modules/discovery/types";
import { ACCESSIBILITY_OPTIONS } from "@/modules/activities/policy";
import { ZONE_CATEGORIES } from "@/modules/zones/policy";

const RadarMap = dynamic(() => import("@/components/maps/RadarMap").then((mod) => mod.RadarMap), {
  ssr: false,
  loading: () => (
    <div className="radar-map-placeholder">
      <LoadingState compact label="Loading map" />
    </div>
  ),
});

interface EphemeralAnchor {
  label: string;
  areaLabel: string | null;
  countryCode: string | null;
  lat: number;
  lng: number;
}

interface RadarClientProps {
  initial: DiscoveryPageData;
  mapTilerKey: string | null;
}

type ViewMode = "split" | "list" | "map";

const WORLD_CENTER = { lat: 20, lng: 0 };

function zoomForRadius(radiusKm: number): number {
  if (radiusKm <= 3) return 13;
  if (radiusKm <= 6) return 12;
  if (radiusKm <= 12) return 11;
  if (radiusKm <= 30) return 10;
  if (radiusKm <= 60) return 9;
  if (radiusKm <= 120) return 8;
  return 7;
}

export function RadarClient({ initial, mapTilerKey }: RadarClientProps) {
  const [result, setResult] = useState<DiscoveryResult>(initial.result);
  const [location, setLocation] = useState<LocationView>(initial.location);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlaceView[]>(initial.savedPlaces);
  const [ephemeral, setEphemeral] = useState<EphemeralAnchor | null>(null);

  const [kind, setKind] = useState<DiscoveryKind>(initial.result.kind);
  const [radiusKm, setRadiusKm] = useState<number>(initial.result.anchor.radiusKm);
  const [category, setCategory] = useState<string>(initial.result.filters.category ?? "");
  const [mode, setMode] = useState<string>(initial.result.filters.mode ?? "");
  const [date, setDate] = useState<DateFilter>(initial.result.filters.date);
  const [accessibility, setAccessibility] = useState<string[]>(
    initial.result.filters.accessibility,
  );
  const [q, setQ] = useState(initial.result.filters.q ?? "");

  const [showLocationPanel, setShowLocationPanel] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveLabel, setSaveLabel] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const abortRef = useRef<AbortController | null>(null);

  const buildParams = useCallback(
    (cursor?: string) => {
      const params = new URLSearchParams();
      params.set("kind", kind);
      params.set("radiusKm", String(radiusKm));
      params.set("date", date);
      if (category) params.set("category", category);
      if (mode) params.set("mode", mode);
      if (q.trim()) params.set("q", q.trim());
      if (accessibility.length > 0) params.set("accessibility", accessibility.join(","));
      if (ephemeral) {
        params.set("lat", String(ephemeral.lat));
        params.set("lng", String(ephemeral.lng));
      }
      if (cursor) params.set("cursor", cursor);
      return params;
    },
    [kind, radiusKm, date, category, mode, q, accessibility, ephemeral],
  );

  const initialKeyRef = useRef(`0:${buildParams().toString()}`);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    const key = `${refreshKey}:${buildParams().toString()}`;
    if (!hasFetchedRef.current && key === initialKeyRef.current) return;
    const timer = setTimeout(() => {
      hasFetchedRef.current = true;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      void apiRequest<DiscoveryResult>(`/api/v1/discovery?${buildParams().toString()}`, {
        signal: controller.signal,
      }).then((response) => {
        if (controller.signal.aborted) return;
        setLoading(false);
        if (!response.ok) {
          setError(response.message);
          return;
        }
        setResult(response.data);
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [buildParams, refreshKey]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  async function loadMore() {
    const cursor =
      kind === "zones"
        ? result.zones?.nextCursor
        : kind === "activities"
          ? result.activities?.nextCursor
          : kind === "quests"
            ? result.quests?.nextCursor
            : null;
    if (!cursor) return;
    setLoadingMore(true);
    setError(null);
    const response = await apiRequest<DiscoveryResult>(
      `/api/v1/discovery?${buildParams(cursor).toString()}`,
    );
    setLoadingMore(false);
    if (!response.ok) {
      setError(response.message);
      return;
    }
    setResult((current) => ({
      ...current,
      zones:
        current.zones && response.data.zones
          ? {
              items: [...current.zones.items, ...response.data.zones.items],
              nextCursor: response.data.zones.nextCursor,
            }
          : current.zones,
      activities:
        current.activities && response.data.activities
          ? {
              items: [...current.activities.items, ...response.data.activities.items],
              nextCursor: response.data.activities.nextCursor,
            }
          : current.activities,
      quests:
        current.quests && response.data.quests
          ? {
              items: [...current.quests.items, ...response.data.quests.items],
              nextCursor: response.data.quests.nextCursor,
            }
          : current.quests,
    }));
  }

  async function runLocationAction(body: Record<string, unknown>, success: string) {
    setLocBusy(true);
    setError(null);
    setNotice(null);
    const response = await apiRequest<{ location: LocationView; savedPlaces: SavedPlaceView[] }>(
      "/api/v1/me/location",
      { method: "POST", body },
    );
    setLocBusy(false);
    if (!response.ok) {
      setError(response.message);
      return false;
    }
    setLocation(response.data.location);
    setSavedPlaces(response.data.savedPlaces);
    setEphemeral(null);
    setRefreshKey((value) => value + 1);
    setNotice(success);
    return true;
  }

  async function locateOnce() {
    setError(null);
    setNotice(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("This browser does not share location. Search for a city instead.");
      setShowLocationPanel(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        void runLocationAction(
          {
            action: "use_once",
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracyMeters: Math.round(position.coords.accuracy),
          },
          "Using your broad area once. We stored only rounded coordinates.",
        ).then((ok) => {
          if (ok) setShowLocationPanel(false);
        });
      },
      () => {
        setLocating(false);
        setShowLocationPanel(true);
        setError(
          "Location permission was denied or unavailable. Search for a city below — manual search needs no permission.",
        );
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 60000 },
    );
  }

  async function saveCityPersisted(city: CitySelection) {
    const ok = await runLocationAction(
      {
        action: "set_city",
        label: city.label,
        areaLabel: city.areaLabel,
        countryCode: city.countryCode ?? undefined,
        lat: city.latCoarse,
        lng: city.lngCoarse,
      },
      `Location set to ${city.label}.`,
    );
    if (ok) setShowLocationPanel(false);
  }

  async function goGlobal() {
    const ok = await runLocationAction({ action: "global" }, "Showing global and online results.");
    if (ok) setShowLocationPanel(false);
  }

  async function toggleDiscovery() {
    if (location.discoveryEnabled) {
      await runLocationAction({ action: "disable" }, "Location discovery turned off.");
    } else {
      await runLocationAction({ action: "enable" }, "Location discovery turned on.");
    }
  }

  async function clearLocation() {
    await runLocationAction({ action: "clear" }, "Saved location cleared.");
  }

  async function togglePeopleOptIn() {
    await runLocationAction(
      { action: "people_opt_in", optIn: !location.peopleRadarOptIn },
      !location.peopleRadarOptIn
        ? "You opted in to the people layer. You can opt out at any time."
        : "You opted out of the people layer.",
    );
  }

  async function saveCurrentArea() {
    if (!saveLabel.trim()) return;
    const anchor = result.anchor;
    const lat = ephemeral?.lat ?? anchor.latCoarse;
    const lng = ephemeral?.lng ?? anchor.lngCoarse;
    if (lat === null || lng === null) {
      setError("Choose a city or area first, then save it.");
      return;
    }
    setLocBusy(true);
    setError(null);
    const response = await apiRequest<SavedPlaceView[]>("/api/v1/saved-places", {
      method: "POST",
      body: {
        label: saveLabel.trim(),
        areaLabel: ephemeral?.areaLabel ?? anchor.areaLabel ?? location.areaLabel ?? anchor.label,
        countryCode: ephemeral?.countryCode ?? location.countryCode ?? undefined,
        lat,
        lng,
      },
    });
    setLocBusy(false);
    if (!response.ok) {
      setError(firstFieldError(response, "label") ?? response.message);
      return;
    }
    setSavedPlaces(response.data);
    setSaveLabel("");
    setNotice("Area saved for quick access.");
  }

  async function removeSavedPlace(id: string) {
    setError(null);
    const response = await apiRequest<SavedPlaceView[]>(`/api/v1/saved-places/${id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setError(response.message);
      return;
    }
    setSavedPlaces(response.data);
  }

  function toggleAccessibility(key: string) {
    setAccessibility((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  }

  const anchor = result.anchor;
  const anchorLabel = ephemeral?.label ?? anchor.label;
  const areaCenter = useMemo(() => {
    if (ephemeral) return { lat: ephemeral.lat, lng: ephemeral.lng };
    if (anchor.latCoarse !== null && anchor.lngCoarse !== null) {
      return { lat: anchor.latCoarse, lng: anchor.lngCoarse };
    }
    return null;
  }, [ephemeral, anchor.latCoarse, anchor.lngCoarse]);
  const hasRadiusView = (anchor.mode === "area" && areaCenter !== null) || ephemeral !== null;
  const mapCenter = areaCenter ?? WORLD_CENTER;
  const mapRadiusKm = hasRadiusView
    ? anchor.mode === "area" && areaCenter
      ? anchor.radiusKm
      : radiusKm
    : null;
  const mapZoom = hasRadiusView ? zoomForRadius(mapRadiusKm ?? radiusKm) : 2;
  const mapContainer = useRef<HTMLDivElement>(null);
  const [mapVisible, setMapVisible] = useState(false);
  useEffect(() => {
    const element = mapContainer.current;
    if (!element || !mapTilerKey) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setMapVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [mapTilerKey]);
  const mapAvailable = Boolean(mapTilerKey);
  const effectiveViewMode: ViewMode = viewMode === "map" && !mapAvailable ? "split" : viewMode;

  const zoneResults = result.zones;
  const activityResults = result.activities;
  const questResults = result.quests;
  const people = result.people;
  const mapPoints = initial.mapPoints ?? { zones: [], activities: [], quests: [] };
  const mapZones = mapPoints.zones.length > 0 ? mapPoints.zones : (zoneResults?.items ?? []);
  const mapActivities =
    mapPoints.activities.length > 0 ? mapPoints.activities : (activityResults?.items ?? []);
  const mapQuests = mapPoints.quests.length > 0 ? mapPoints.quests : (questResults?.items ?? []);

  return (
    <div className="radar-shell">
      <div className="toolbar">
        <div className="radar-location">
          <div className="radar-anchor">
            <span className="field-hint" style={{ margin: 0 }}>
              {ephemeral
                ? "Previewing an area (not saved)"
                : anchor.mode === "area"
                  ? `Discovering near ${anchorLabel}`
                  : location.discoveryEnabled
                    ? "Global discovery"
                    : "Location discovery is off"}
            </span>
            <strong>
              {anchorLabel}
              {anchor.mode === "area" ? ` · within ${anchor.radiusKm} km` : ""}
            </strong>
          </div>
          <div className="action-bar">
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => setShowLocationPanel((current) => !current)}
              aria-expanded={showLocationPanel}
            >
              <MapIcon size={15} aria-hidden="true" />
              Change area
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void locateOnce()}
              disabled={locating || locBusy}
            >
              <LocateFixed size={15} aria-hidden="true" />
              {locating ? "Finding area…" : "Use my location once"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void goGlobal()}
              disabled={locBusy}
            >
              <Crosshair size={15} aria-hidden="true" />
              Global
            </Button>
          </div>
        </div>
        <p className="field-hint" style={{ margin: 0 }}>
          We never store or show an exact device location. Device sharing is one-shot and rounded to
          about 1.1 km. Manual city search works without any permission.
        </p>

        {showLocationPanel ? (
          <div className="stack" style={{ gap: 14 }}>
            <CityPicker
              value={null}
              onChange={() => undefined}
              label="Search a city or area"
              hint="Pick a result to preview results around it. Nothing is saved unless you choose “Set as my location”."
              actionLabel="Preview"
              onPick={(selection) =>
                setEphemeral({
                  label: selection.label,
                  areaLabel: selection.areaLabel,
                  countryCode: selection.countryCode,
                  lat: Number(selection.latCoarse.toFixed(2)),
                  lng: Number(selection.lngCoarse.toFixed(2)),
                })
              }
            />
            {ephemeral ? (
              <div className="action-bar">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={locBusy}
                  onClick={() =>
                    void saveCityPersisted({
                      label: ephemeral.label,
                      areaLabel: ephemeral.areaLabel ?? ephemeral.label,
                      countryCode: ephemeral.countryCode,
                      latCoarse: ephemeral.lat,
                      lngCoarse: ephemeral.lng,
                    })
                  }
                >
                  Set “{ephemeral.label}” as my location
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEphemeral(null)}
                  disabled={locBusy}
                >
                  Clear preview
                </Button>
              </div>
            ) : null}

            {savedPlaces.length > 0 ? (
              <div className="field">
                <span className="label">Saved places</span>
                <ul className="saved-places">
                  {savedPlaces.map((place) => (
                    <li key={place.id} className="saved-place">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          setEphemeral({
                            label: place.label,
                            areaLabel: place.areaLabel,
                            countryCode: place.countryCode,
                            lat: place.latCoarse,
                            lng: place.lngCoarse,
                          })
                        }
                      >
                        {place.label}
                      </button>
                      <button
                        type="button"
                        className="chip-remove"
                        aria-label={`Remove saved place ${place.label}`}
                        onClick={() => void removeSavedPlace(place.id)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {anchor.mode === "area" || ephemeral ? (
              <div className="toolbar-row">
                <div className="field">
                  <Label htmlFor="save-area-label">Save this area</Label>
                  <Input
                    id="save-area-label"
                    value={saveLabel}
                    maxLength={80}
                    placeholder="e.g. Home city or Work"
                    onChange={(event) => setSaveLabel(event.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="default"
                  onClick={() => void saveCurrentArea()}
                  disabled={locBusy || !saveLabel.trim()}
                >
                  <Save size={15} aria-hidden="true" />
                  Save area
                </Button>
              </div>
            ) : null}

            <div className="action-bar">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void toggleDiscovery()}
                disabled={locBusy}
              >
                {location.discoveryEnabled
                  ? "Turn location discovery off"
                  : "Turn location discovery on"}
              </Button>
              {location.latCoarse !== null ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void clearLocation()}
                  disabled={locBusy}
                >
                  Clear saved location
                </Button>
              ) : null}
            </div>

            {location.peopleRadarAvailable ? (
              <label className="inline-flex items-center gap-2" htmlFor="people-opt-in">
                <input
                  id="people-opt-in"
                  type="checkbox"
                  checked={location.peopleRadarOptIn}
                  onChange={() => void togglePeopleOptIn()}
                  disabled={locBusy || !location.discoveryEnabled}
                />
                <span>Show me opted-in people nearby (approximate distance band only)</span>
              </label>
            ) : null}
          </div>
        ) : null}

        {notice ? (
          <p className="field-success" role="status" style={{ margin: 0 }}>
            {notice}
          </p>
        ) : null}
        {error ? (
          <p className="field-error" role="alert" style={{ margin: 0 }}>
            {error}
          </p>
        ) : null}
      </div>

      <div className="toolbar">
        <div className="toolbar-row">
          <div className="segmented" role="tablist" aria-label="Result type">
            {(["all", "zones", "activities", "quests"] as const).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={kind === item}
                onClick={() => setKind(item)}
              >
                {item === "all"
                  ? "All"
                  : item === "zones"
                    ? "Zones"
                    : item === "activities"
                      ? "Activities"
                      : "Quests"}
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Result view">
            <button
              type="button"
              aria-pressed={effectiveViewMode === "split"}
              onClick={() => setViewMode("split")}
            >
              Map + list
            </button>
            <button
              type="button"
              aria-pressed={effectiveViewMode === "list"}
              onClick={() => setViewMode("list")}
            >
              List
            </button>
            <button
              type="button"
              aria-pressed={effectiveViewMode === "map"}
              onClick={() => setViewMode("map")}
              disabled={!mapAvailable}
              title={mapAvailable ? undefined : "Map tiles are not configured"}
            >
              Map
            </button>
          </div>
        </div>

        <div className="toolbar-row">
          <div className="field" style={{ flexBasis: 240 }}>
            <Label htmlFor="radar-q">Search</Label>
            <Input
              id="radar-q"
              type="search"
              value={q}
              maxLength={80}
              placeholder="Zones or activities"
              onChange={(event) => setQ(event.target.value)}
            />
          </div>
          <div className="field field-narrow">
            <Label htmlFor="radar-radius">Radius</Label>
            <Select
              id="radar-radius"
              value={String(radiusKm)}
              onChange={(event) => setRadiusKm(Number(event.target.value))}
              disabled={anchor.mode === "global" && !ephemeral}
            >
              {RADIUS_STEPS_KM.map((step) => (
                <option key={step} value={step}>
                  {step} km
                </option>
              ))}
            </Select>
          </div>
          <div className="field field-narrow">
            <Label htmlFor="radar-category">Category</Label>
            <Select
              id="radar-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">All categories</option>
              {ZONE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </div>
          {kind !== "zones" ? (
            <>
              <div className="field field-narrow">
                <Label htmlFor="radar-mode">Format</Label>
                <Select
                  id="radar-mode"
                  value={mode}
                  onChange={(event) => setMode(event.target.value)}
                >
                  <option value="">Any format</option>
                  {DISCOVERY_MODES.map((item: DiscoveryMode) => (
                    <option key={item} value={item}>
                      {DISCOVERY_MODE_LABELS[item]}
                    </option>
                  ))}
                </Select>
              </div>
              {kind !== "quests" ? (
                <div className="field field-narrow">
                  <Label htmlFor="radar-date">Date</Label>
                  <Select
                    id="radar-date"
                    value={date}
                    onChange={(event) => setDate(event.target.value as DateFilter)}
                  >
                    {DATE_FILTERS.map((item) => (
                      <option key={item} value={item}>
                        {DATE_FILTER_LABELS[item]}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {kind !== "zones" && kind !== "quests" ? (
          <div className="field">
            <span className="label">Accessibility</span>
            <div className="chip-list" role="group" aria-label="Accessibility filter">
              {ACCESSIBILITY_OPTIONS.map((option) => {
                const active = accessibility.includes(option.key);
                return (
                  <button
                    key={option.key}
                    type="button"
                    className="chip"
                    aria-pressed={active}
                    onClick={() => toggleAccessibility(option.key)}
                    style={active ? { background: "var(--ink)", color: "var(--bg)" } : undefined}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        <p className="field-hint" style={{ margin: 0 }} role="status">
          {loading ? "Updating results…" : "Distances are shown as bands, never exact coordinates."}
        </p>
      </div>

      <div className={cn("radar-layout", `radar-layout-mode-${effectiveViewMode}`)}>
        <div ref={mapContainer} className="radar-map-wrap">
          {effectiveViewMode === "list" ? null : mapAvailable && mapTilerKey ? (
            mapVisible ? (
              <RadarMap
                apiKey={mapTilerKey}
                center={mapCenter}
                zoom={mapZoom}
                radiusKm={mapRadiusKm}
                zones={mapZones}
                activities={mapActivities}
                quests={mapQuests}
              />
            ) : (
              <LoadingState compact label="Loading map" />
            )
          ) : (
            <div className="radar-map-placeholder" role="status">
              Map tiles are not configured right now. Use the list to browse results.
            </div>
          )}
        </div>

        <div className="radar-list" aria-busy={loading}>
          {zoneResults ? (
            <section aria-labelledby="radar-zones-heading">
              <div className="section-title-row">
                <h2 id="radar-zones-heading">
                  {anchor.mode === "area" ? "Zones nearby" : "Public online & global Zones"}
                </h2>
                <span className="muted">{zoneResults.items.length} shown</span>
              </div>
              {zoneResults.items.length === 0 ? (
                <div className="state-box">
                  <h3>No matching Zones</h3>
                  <p>
                    {anchor.mode === "area"
                      ? "Try a wider radius, another category or a nearby city."
                      : "No public online or global Zones match these filters yet."}
                  </p>
                </div>
              ) : (
                <div className="zone-grid">
                  {zoneResults.items.map((zone) => (
                    <ZoneCard key={zone.id} zone={zone} />
                  ))}
                </div>
              )}
              {kind === "zones" && zoneResults.nextCursor ? (
                <div className="row" style={{ marginTop: 12 }}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void loadMore()}
                    disabled={loadingMore}
                  >
                    {loadingMore ? "Loading…" : "Load more Zones"}
                  </Button>
                </div>
              ) : null}
            </section>
          ) : null}

          {activityResults ? (
            <section aria-labelledby="radar-activities-heading">
              <div className="section-title-row">
                <h2 id="radar-activities-heading">
                  {anchor.mode === "area" ? "Activities nearby" : "Online & global activities"}
                </h2>
                <span className="muted">{activityResults.items.length} shown</span>
              </div>
              {activityResults.items.length === 0 ? (
                <div className="state-box">
                  <h3>No matching activities</h3>
                  <p>
                    {anchor.mode === "area"
                      ? "Try a wider radius, another date or clear some accessibility filters."
                      : "No upcoming online or global activities match these filters yet."}
                  </p>
                </div>
              ) : (
                <div className="activity-list">
                  {activityResults.items.map((activity) => (
                    <ActivityCard key={activity.id} activity={activity} />
                  ))}
                </div>
              )}
              {kind === "activities" && activityResults.nextCursor ? (
                <div className="row" style={{ marginTop: 12 }}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void loadMore()}
                    disabled={loadingMore}
                  >
                    {loadingMore ? "Loading…" : "Load more activities"}
                  </Button>
                </div>
              ) : null}
            </section>
          ) : null}

          {questResults ? (
            <section aria-labelledby="radar-quests-heading">
              <div className="section-title-row">
                <h2 id="radar-quests-heading">
                  {anchor.mode === "area" ? "Quests available nearby" : "Online & global quests"}
                </h2>
                <span className="muted">{questResults.items.length} shown</span>
              </div>
              {questResults.items.length === 0 ? (
                <div className="state-box">
                  <h3>No matching quests</h3>
                  <p>
                    {anchor.mode === "area"
                      ? "Try a wider radius, another category or a nearby city."
                      : "No online or global quests are open for participation right now."}
                  </p>
                </div>
              ) : (
                <div className="quest-grid">
                  {questResults.items.map((quest) => (
                    <article className="card quest-card" key={quest.id}>
                      <div className="quest-card-head">
                        <span className="quest-status">{quest.statusLabel}</span>
                        <span className="muted">{quest.zoneName}</span>
                      </div>
                      <h2>
                        <Link href={`/quests/${quest.id}`} className="quest-title-link">
                          {quest.title}
                        </Link>
                      </h2>
                      <p>{quest.goal}</p>
                      <div className="quest-meta">
                        <span>{quest.questType}</span>
                        <span>{quest.format}</span>
                        <span>{quest.mode}</span>
                        {quest.distanceBand ? <span>{quest.distanceBand.label}</span> : null}
                        <span>{quest.participantCount} joined</span>
                      </div>
                      <dl className="quest-deadlines">
                        <div>
                          <dt>Submit by</dt>
                          <dd>{formatUtcDateTime(quest.submissionDeadline)}</dd>
                        </div>
                      </dl>
                      <Link href={`/quests/${quest.id}`} className="btn btn-primary btn-sm">
                        Open quest
                      </Link>
                    </article>
                  ))}
                </div>
              )}
              {kind === "quests" && questResults.nextCursor ? (
                <div className="row" style={{ marginTop: 12 }}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void loadMore()}
                    disabled={loadingMore}
                  >
                    {loadingMore ? "Loading…" : "Load more quests"}
                  </Button>
                </div>
              ) : null}
            </section>
          ) : null}

          {people ? (
            <section aria-labelledby="radar-people-heading">
              <div className="section-title-row">
                <h2 id="radar-people-heading">People nearby (opt-in)</h2>
              </div>
              <p className="field-hint" style={{ marginTop: 0 }}>
                Only members who opted in appear here, with an approximate distance band and no
                coordinates.
              </p>
              {people.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  No opted-in members nearby right now.
                </p>
              ) : (
                <ul className="person-list">
                  {people.map((person) => (
                    <li key={person.username} className="person-row">
                      <Avatar src={person.image} name={person.displayName} size="sm" />
                      <div className="person-row-text" style={{ flex: 1 }}>
                        <Link href={`/u/${person.username}`}>{person.displayName}</Link>
                        <small>
                          @{person.username}
                          {person.areaLabel ? ` · ${person.areaLabel}` : ""}
                        </small>
                      </div>
                      <Badge tone="lilac">{person.distanceBand.label}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          <p className="field-hint" style={{ margin: 0 }}>
            <Search size={13} aria-hidden="true" /> Not finding what you want?{" "}
            <Link href="/zones/new" className="text-link">
              Create a Zone
            </Link>{" "}
            or{" "}
            <Link href="/activities/new" className="text-link">
              host an activity
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import L from "leaflet";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { MAP_ATTRIBUTION, buildMapTilerTileUrl } from "@/lib/maps/config";
import type {
  DiscoveryActivityItem,
  DiscoveryQuestItem,
  DiscoveryZoneItem,
} from "@/modules/discovery/types";

interface RadarMapProps {
  apiKey: string;
  center: { lat: number; lng: number };
  zoom: number;
  radiusKm: number | null;
  zones: DiscoveryZoneItem[];
  activities: DiscoveryActivityItem[];
  quests: DiscoveryQuestItem[];
}

const zoneIcon = L.divIcon({
  className: "radar-marker",
  html: '<div class="radar-pin"><span>Z</span></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 34],
  popupAnchor: [0, -30],
});

const activityIcon = L.divIcon({
  className: "radar-marker",
  html: '<div class="radar-pin radar-pin-activity"><span>A</span></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 34],
  popupAnchor: [0, -30],
});

const questIcon = L.divIcon({
  className: "radar-marker",
  html: '<div class="radar-pin radar-pin-quest"><span>Q</span></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 34],
  popupAnchor: [0, -30],
});

function Recenter({ center, zoom }: { center: { lat: number; lng: number }; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], zoom, { animate: false });
  }, [center.lat, center.lng, zoom, map]);
  return null;
}

function isInsideRadius(
  center: { lat: number; lng: number },
  radiusKm: number,
  lat: number,
  lng: number,
): boolean {
  return L.latLng(center.lat, center.lng).distanceTo([lat, lng]) <= radiusKm * 1000;
}

/**
 * Leaflet map on MapTiler raster tiles. District-level "center" is the closest
 * anchor the member chose (never their device position). Markers only exist for
 * coarse Zone/activity coordinates; the people layer is never mapped. The radius
 * circle is an overlay/filter: all world pins stay visible, pins outside the
 * radius are dimmed.
 */
export function RadarMap({
  apiKey,
  center,
  zoom,
  radiusKm,
  zones,
  activities,
  quests,
}: RadarMapProps) {
  const url = useMemo(() => buildMapTilerTileUrl(apiKey), [apiKey]);
  const mappedZones = zones.filter(
    (zone) => !zone.isOnline && zone.latCoarse !== null && zone.lngCoarse !== null,
  );
  const mappedActivities = activities.filter(
    (activity) =>
      activity.format !== "online" && activity.latCoarse !== null && activity.lngCoarse !== null,
  );
  const mappedQuests = quests.filter(
    (quest) => quest.latCoarse !== null && quest.lngCoarse !== null,
  );

  return (
    <div className="radar-map-stage">
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        minZoom={2}
        maxZoom={18}
        scrollWheelZoom
        worldCopyJump
        className="radar-map"
        aria-label="World map of Zones and activities with radius overlay"
      >
        <TileLayer url={url} attribution={MAP_ATTRIBUTION} />
        <Recenter center={center} zoom={zoom} />
        {radiusKm !== null ? (
          <Circle
            center={[center.lat, center.lng]}
            radius={radiusKm * 1000}
            pathOptions={{
              color: "#221a2e",
              weight: 3,
              dashArray: "10 8",
              fillColor: "#b892ff",
              fillOpacity: 0.12,
            }}
          />
        ) : null}
        {mappedZones.map((zone) => {
          const lat = zone.latCoarse as number;
          const lng = zone.lngCoarse as number;
          const dimmed = radiusKm !== null && !isInsideRadius(center, radiusKm, lat, lng);
          return (
            <Marker
              key={`zone-${zone.id}`}
              position={[lat, lng]}
              icon={zoneIcon}
              opacity={dimmed ? 0.28 : 1}
            >
              <Popup>
                <strong>{zone.name}</strong>
                <br />
                <span>{zone.category}</span>
                {zone.distanceBand ? <> · {zone.distanceBand.label}</> : null}
                {dimmed ? <> · outside radius</> : null}
                <br />
                <Link href={`/zones/${zone.slug}`}>Open Zone</Link>
              </Popup>
            </Marker>
          );
        })}
        {mappedActivities.map((activity) => {
          const lat = activity.latCoarse as number;
          const lng = activity.lngCoarse as number;
          const dimmed = radiusKm !== null && !isInsideRadius(center, radiusKm, lat, lng);
          return (
            <Marker
              key={`activity-${activity.id}`}
              position={[lat, lng]}
              icon={activityIcon}
              opacity={dimmed ? 0.28 : 1}
            >
              <Popup>
                <strong>{activity.title}</strong>
                <br />
                <span>{activity.areaLabel ?? "Approximate area"}</span>
                {activity.distanceBand ? <> · {activity.distanceBand.label}</> : null}
                {dimmed ? <> · outside radius</> : null}
                <br />
                <Link href={`/activities/${activity.id}`}>Open activity</Link>
              </Popup>
            </Marker>
          );
        })}
        {mappedQuests.map((quest) => {
          const lat = quest.latCoarse as number;
          const lng = quest.lngCoarse as number;
          const dimmed = radiusKm !== null && !isInsideRadius(center, radiusKm, lat, lng);
          return (
            <Marker
              key={`quest-${quest.id}`}
              position={[lat, lng]}
              icon={questIcon}
              opacity={dimmed ? 0.28 : 1}
            >
              <Popup>
                <strong>{quest.title}</strong>
                <br />
                <span>
                  {quest.zoneName}
                  {quest.areaLabel ? ` · ${quest.areaLabel}` : ""}
                </span>
                {quest.distanceBand ? <> · {quest.distanceBand.label}</> : null}
                {dimmed ? <> · outside radius</> : null}
                <br />
                <Link href={`/quests/${quest.id}`}>Open quest</Link>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      <div className="radar-sweep" aria-hidden="true" />
      <div className="radar-hud" aria-hidden="true">
        Scanning world
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import L from "leaflet";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { MAP_ATTRIBUTION, buildMapTilerTileUrl } from "@/lib/maps/config";
import type { DiscoveryActivityItem, DiscoveryZoneItem } from "@/modules/discovery/types";

interface RadarMapProps {
  apiKey: string;
  center: { lat: number; lng: number };
  radiusKm: number;
  zones: DiscoveryZoneItem[];
  activities: DiscoveryActivityItem[];
}

function zoomForRadius(radiusKm: number): number {
  if (radiusKm <= 3) return 13;
  if (radiusKm <= 6) return 12;
  if (radiusKm <= 12) return 11;
  if (radiusKm <= 30) return 10;
  if (radiusKm <= 60) return 9;
  if (radiusKm <= 120) return 8;
  return 7;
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

function Recenter({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng]);
  }, [center.lat, center.lng, map]);
  return null;
}

/**
 * Leaflet map on MapTiler raster tiles. District-level "center" is the closest
 * anchor the member chose (never their device position). Markers only exist for
 * coarse Zone/activity coordinates; the people layer is never mapped.
 */
export function RadarMap({ apiKey, center, radiusKm, zones, activities }: RadarMapProps) {
  const url = useMemo(() => buildMapTilerTileUrl(apiKey), [apiKey]);
  const zoom = zoomForRadius(radiusKm);
  const mappedZones = zones.filter(
    (zone) => !zone.isOnline && zone.latCoarse !== null && zone.lngCoarse !== null,
  );
  const mappedActivities = activities.filter(
    (activity) =>
      activity.format !== "online" && activity.latCoarse !== null && activity.lngCoarse !== null,
  );

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      scrollWheelZoom={false}
      className="radar-map"
      aria-label="Map of Zones and activities near the selected area"
    >
      <TileLayer url={url} attribution={MAP_ATTRIBUTION} />
      <Recenter center={center} />
      <Circle
        center={[center.lat, center.lng]}
        radius={radiusKm * 1000}
        pathOptions={{ color: "#221a2e", weight: 2, fillOpacity: 0.04 }}
      />
      {mappedZones.map((zone) => (
        <Marker
          key={`zone-${zone.id}`}
          position={[zone.latCoarse as number, zone.lngCoarse as number]}
          icon={zoneIcon}
        >
          <Popup>
            <strong>{zone.name}</strong>
            <br />
            <span>{zone.category}</span>
            {zone.distanceBand ? <> · {zone.distanceBand.label}</> : null}
            <br />
            <Link href={`/zones/${zone.slug}`}>Open Zone</Link>
          </Popup>
        </Marker>
      ))}
      {mappedActivities.map((activity) => (
        <Marker
          key={`activity-${activity.id}`}
          position={[activity.latCoarse as number, activity.lngCoarse as number]}
          icon={activityIcon}
        >
          <Popup>
            <strong>{activity.title}</strong>
            <br />
            <span>{activity.areaLabel ?? "Approximate area"}</span>
            {activity.distanceBand ? <> · {activity.distanceBand.label}</> : null}
            <br />
            <Link href={`/activities/${activity.id}`}>Open activity</Link>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

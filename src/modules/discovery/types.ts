// Client-safe discovery DTOs.
import type { DistanceBandInfo } from "@/lib/maps/geo";
import type { ActivitySummary } from "@/modules/activities/types";
import type { ZoneSummary } from "@/modules/zones/types";
import type {
  DateFilter,
  DiscoveryKind,
  DiscoveryMode,
  LocationSource,
} from "@/modules/discovery/policy";

export interface LocationView {
  discoveryEnabled: boolean;
  peopleRadarOptIn: boolean;
  peopleRadarAvailable: boolean;
  source: LocationSource | null;
  cityLabel: string | null;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number | null;
  lngCoarse: number | null;
  updatedAt: string | null;
}

export interface LocationSearchResult {
  label: string;
  areaLabel: string;
  countryCode: string | null;
  latCoarse: number;
  lngCoarse: number;
  origin: "cache" | "geoapify" | "builtin";
}

export interface SavedPlaceView {
  id: string;
  label: string;
  areaLabel: string | null;
  countryCode: string | null;
  latCoarse: number;
  lngCoarse: number;
  createdAt: string;
}

export interface DiscoveryZoneItem extends ZoneSummary {
  distanceBand: DistanceBandInfo | null;
}

export interface DiscoveryActivityItem extends ActivitySummary {
  distanceBand: DistanceBandInfo | null;
}

export interface PeopleLayerItem {
  username: string;
  displayName: string;
  image: string | null;
  areaLabel: string | null;
  distanceBand: DistanceBandInfo;
}

export interface DiscoveryAnchor {
  mode: "area" | "global";
  label: string;
  areaLabel: string | null;
  source: LocationSource | null;
  latCoarse: number | null;
  lngCoarse: number | null;
  radiusKm: number;
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number } | null;
}

export interface DiscoveryResult {
  kind: DiscoveryKind;
  anchor: DiscoveryAnchor;
  filters: {
    category: string | null;
    mode: DiscoveryMode | null;
    date: DateFilter;
    accessibility: string[];
    q: string | null;
  };
  zones: { items: DiscoveryZoneItem[]; nextCursor: string | null } | null;
  activities: { items: DiscoveryActivityItem[]; nextCursor: string | null } | null;
  people: PeopleLayerItem[] | null;
  peopleLayerEnabled: boolean;
}

export interface DiscoveryPageData {
  location: LocationView;
  savedPlaces: SavedPlaceView[];
  result: DiscoveryResult;
}

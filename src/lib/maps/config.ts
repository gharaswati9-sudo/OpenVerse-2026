export const MAPTILER_STYLE_URL_TEMPLATE =
  "https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key={key}";

export const MAP_ATTRIBUTION = "© MapTiler © OpenStreetMap contributors";

export function buildMapTilerTileUrl(key: string): string {
  return MAPTILER_STYLE_URL_TEMPLATE.replace("{key}", encodeURIComponent(key.trim()));
}

// Built-in coarse city list: manual city selection always works, even when the
// geocoding provider is not configured, rate-limited or down. Coordinates are
// deliberately coarse (2 decimals, about 1.1 km).

export interface BuiltInCity {
  label: string;
  areaLabel: string;
  countryCode: string;
  lat: number;
  lng: number;
}

export const BUILT_IN_CITIES: readonly BuiltInCity[] = [
  { label: "Bengaluru, India", areaLabel: "Bengaluru", countryCode: "IN", lat: 12.97, lng: 77.59 },
  { label: "Mumbai, India", areaLabel: "Mumbai", countryCode: "IN", lat: 19.08, lng: 72.88 },
  { label: "New Delhi, India", areaLabel: "New Delhi", countryCode: "IN", lat: 28.61, lng: 77.21 },
  { label: "Hyderabad, India", areaLabel: "Hyderabad", countryCode: "IN", lat: 17.39, lng: 78.49 },
  { label: "Chennai, India", areaLabel: "Chennai", countryCode: "IN", lat: 13.08, lng: 80.27 },
  { label: "Kolkata, India", areaLabel: "Kolkata", countryCode: "IN", lat: 22.57, lng: 88.36 },
  { label: "Pune, India", areaLabel: "Pune", countryCode: "IN", lat: 18.52, lng: 73.86 },
  { label: "Ahmedabad, India", areaLabel: "Ahmedabad", countryCode: "IN", lat: 23.02, lng: 72.57 },
  { label: "Jaipur, India", areaLabel: "Jaipur", countryCode: "IN", lat: 26.91, lng: 75.79 },
  { label: "Kochi, India", areaLabel: "Kochi", countryCode: "IN", lat: 9.93, lng: 76.27 },
  {
    label: "Chandigarh, India",
    areaLabel: "Chandigarh",
    countryCode: "IN",
    lat: 30.73,
    lng: 76.78,
  },
  { label: "Lucknow, India", areaLabel: "Lucknow", countryCode: "IN", lat: 26.85, lng: 80.95 },
  { label: "Bhopal, India", areaLabel: "Bhopal", countryCode: "IN", lat: 23.26, lng: 77.41 },
  { label: "Indore, India", areaLabel: "Indore", countryCode: "IN", lat: 22.72, lng: 75.86 },
  { label: "Surat, India", areaLabel: "Surat", countryCode: "IN", lat: 21.17, lng: 72.83 },
  { label: "Nagpur, India", areaLabel: "Nagpur", countryCode: "IN", lat: 21.15, lng: 79.09 },
  { label: "Patna, India", areaLabel: "Patna", countryCode: "IN", lat: 25.59, lng: 85.14 },
  { label: "Guwahati, India", areaLabel: "Guwahati", countryCode: "IN", lat: 26.14, lng: 91.74 },
  {
    label: "Bhubaneswar, India",
    areaLabel: "Bhubaneswar",
    countryCode: "IN",
    lat: 20.3,
    lng: 85.82,
  },
  {
    label: "Coimbatore, India",
    areaLabel: "Coimbatore",
    countryCode: "IN",
    lat: 11.02,
    lng: 76.96,
  },
  {
    label: "London, United Kingdom",
    areaLabel: "London",
    countryCode: "GB",
    lat: 51.51,
    lng: -0.13,
  },
  {
    label: "New York, United States",
    areaLabel: "New York",
    countryCode: "US",
    lat: 40.71,
    lng: -74.01,
  },
  {
    label: "San Francisco, United States",
    areaLabel: "San Francisco",
    countryCode: "US",
    lat: 37.77,
    lng: -122.42,
  },
  { label: "Berlin, Germany", areaLabel: "Berlin", countryCode: "DE", lat: 52.52, lng: 13.41 },
  { label: "Paris, France", areaLabel: "Paris", countryCode: "FR", lat: 48.86, lng: 2.35 },
  {
    label: "Amsterdam, Netherlands",
    areaLabel: "Amsterdam",
    countryCode: "NL",
    lat: 52.37,
    lng: 4.9,
  },
  { label: "Singapore", areaLabel: "Singapore", countryCode: "SG", lat: 1.35, lng: 103.82 },
  {
    label: "Dubai, United Arab Emirates",
    areaLabel: "Dubai",
    countryCode: "AE",
    lat: 25.2,
    lng: 55.27,
  },
  { label: "Tokyo, Japan", areaLabel: "Tokyo", countryCode: "JP", lat: 35.68, lng: 139.69 },
  { label: "Sydney, Australia", areaLabel: "Sydney", countryCode: "AU", lat: -33.87, lng: 151.21 },
  { label: "Toronto, Canada", areaLabel: "Toronto", countryCode: "CA", lat: 43.65, lng: -79.38 },
  {
    label: "Cape Town, South Africa",
    areaLabel: "Cape Town",
    countryCode: "ZA",
    lat: -33.92,
    lng: 18.42,
  },
  { label: "Nairobi, Kenya", areaLabel: "Nairobi", countryCode: "KE", lat: -1.29, lng: 36.82 },
  {
    label: "Sao Paulo, Brazil",
    areaLabel: "Sao Paulo",
    countryCode: "BR",
    lat: -23.55,
    lng: -46.63,
  },
  {
    label: "Mexico City, Mexico",
    areaLabel: "Mexico City",
    countryCode: "MX",
    lat: 19.43,
    lng: -99.13,
  },
];

export function searchBuiltInCities(query: string, limit = 5): BuiltInCity[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2) return [];
  const scored = BUILT_IN_CITIES.map((city) => {
    const haystack = `${city.label} ${city.areaLabel} ${city.countryCode}`.toLowerCase();
    const area = city.areaLabel.toLowerCase();
    let score = -1;
    if (haystack === normalized) score = 100;
    else if (area.startsWith(normalized)) score = 80;
    else if (haystack.startsWith(normalized)) score = 70;
    else if (area.includes(normalized)) score = 50;
    else if (haystack.includes(normalized)) score = 40;
    return { city, score };
  })
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score || a.city.label.localeCompare(b.city.label));
  return scored.slice(0, limit).map((item) => item.city);
}

/** Finds the nearest built-in city to a coarse point, within maxKm. */
export function nearestBuiltInCity(lat: number, lng: number, maxKm = 80): BuiltInCity | null {
  let best: BuiltInCity | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const city of BUILT_IN_CITIES) {
    const dLat = (city.lat - lat) * 111;
    const dLng = (city.lng - lng) * 111 * Math.max(0.1, Math.cos((lat * Math.PI) / 180));
    const distance = Math.sqrt(dLat * dLat + dLng * dLng);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = city;
    }
  }
  return best && bestDistance <= maxKm ? best : null;
}

import { facilityQuery, readFacilities } from "./mapFacilities.js";

const endpoints = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

export async function loadFacilities(location, signal) {
  const params = new URLSearchParams({ data: facilityQuery(location) });
  for (const endpoint of endpoints) {
    signal.throwIfAborted();
    try {
      const response = await fetch(`${endpoint}?${params}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
      });
      if (!response.ok) throw new Error("Facility service unavailable");
      return readFacilities(await response.json(), location).sort(
        (a, b) => a.distanceKm - b.distanceKm,
      );
    } catch (error) {
      signal.throwIfAborted();
      if (endpoint === endpoints.at(-1)) throw error;
    }
  }
}

import { useCallback, useEffect, useState } from "react";
import { facilityQuery, readFacilities } from "./mapFacilities";

const loading = { status: "loading", facilities: [], selected: null };

export default function useCriticalFacilities({ lat, lon }, enabled = true) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [mapReady, setMapReady] = useState(false);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const select = useCallback(
    (id) =>
      setResult((current) =>
        current ? { ...current, selected: { id } } : current,
      ),
    [],
  );
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let disposed = false;
    const timeout = setTimeout(() => controller.abort(), 25000);
    // Defer one tick so StrictMode's discarded effect does not send a second request.
    const start = setTimeout(async () => {
      setResult({ ...loading, lat, lon, attempt });
      try {
        const response = await fetch(
          "https://overpass-api.de/api/interpreter",
          {
            method: "POST",
            body: new URLSearchParams({ data: facilityQuery({ lat, lon }) }),
            signal: controller.signal,
          },
        );
        if (!response.ok) throw new Error("Facility service unavailable");
        const facilities = readFacilities(await response.json(), {
          lat,
          lon,
        }).sort((a, b) => a.distanceKm - b.distanceKm);
        if (!disposed)
          setResult({
            lat,
            lon,
            attempt,
            facilities,
            status: facilities.length ? "available" : "empty",
            selected: null,
          });
      } catch {
        if (!disposed)
          setResult({ ...loading, lat, lon, attempt, status: "error" });
      } finally {
        clearTimeout(timeout);
      }
    }, 0);
    return () => {
      disposed = true;
      clearTimeout(start);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [lat, lon, enabled, attempt]);
  const current =
    result?.lat === lat && result?.lon === lon && result?.attempt === attempt
      ? result
      : loading;
  return { ...current, retry, select, mapReady, setMapReady };
}

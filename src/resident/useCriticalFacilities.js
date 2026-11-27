import { useCallback, useEffect, useState } from "react";
import { loadFacilities } from "./loadFacilities";
import { offlineStore } from "../offline/offlineStore";
import { readSavedFacilities } from "../offline/facilities";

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
    const online = () => retry();
    addEventListener("online", online);
    return () => removeEventListener("online", online);
  }, [enabled, retry]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let disposed = false;
    // Defer one tick so StrictMode's discarded effect does not send a second request.
    const start = setTimeout(async () => {
      setResult({ ...loading, lat, lon, attempt });
      try {
        const saved = !navigator.onLine
          ? readSavedFacilities(await offlineStore.get(), { lat, lon })
          : null;
        if (!navigator.onLine && !saved) throw new Error("No saved facilities");
        const facilities = saved?.items ?? await loadFacilities({ lat, lon }, controller.signal);
        if (!disposed)
          setResult({
            lat,
            lon,
            attempt,
            facilities,
            status: facilities.length ? "available" : "empty",
            selected: null,
            fetchedAt: saved?.savedAt ?? new Date().toISOString(),
            savedAt: saved?.savedAt ?? null,
          });
      } catch {
        const saved = readSavedFacilities(await offlineStore.get(), { lat, lon });
        if (!disposed)
          setResult(saved ? {
            lat, lon, attempt, facilities: saved.items,
            status: saved.items.length ? "available" : "empty", selected: null,
            fetchedAt: saved.savedAt, savedAt: saved.savedAt,
          } : { ...loading, lat, lon, attempt, status: "error" });
      }
    }, 0);
    return () => {
      disposed = true;
      clearTimeout(start);
      controller.abort();
    };
  }, [lat, lon, enabled, attempt]);
  const current =
    result?.lat === lat && result?.lon === lon && result?.attempt === attempt
      ? result
      : loading;
  return { ...current, retry, select, mapReady, setMapReady };
}

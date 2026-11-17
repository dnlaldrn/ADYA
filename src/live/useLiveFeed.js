import { useEffect, useState } from "react";
import { offlineStore } from "../offline/offlineStore";

// Fetches one live envelope and refreshes it. Unreachable API: the saved offline copy (marked offline), else unavailable.
export function useLiveFeed(
  feed,
  query = "",
  refreshMs = 10 * 60e3,
  enabled = true,
) {
  const [state, setState] = useState({
    envelope: null,
    loading: true,
    offline: false,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    let abort;
    async function load() {
      abort?.abort();
      abort = new AbortController();
      try {
        const response = await fetch(`/api/live/${feed}${query}`, {
          signal: abort.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`Live feed ${response.status}`);
        setState({
          envelope: await response.json(),
          loading: false,
          offline: false,
        });
      } catch (error) {
        if (error.name === "AbortError") return;
        // A network failure (Wi-Fi without internet) uses the saved copy too, as the assessment does.
        const bundle =
          navigator.onLine && error.name !== "TypeError"
            ? null
            : await offlineStore.get();
        const saved = bundle?.feeds?.[feed];
        // A point reading (forecast, rainfall) is only valid for the area it was saved for.
        const sameArea =
          !query ||
          query === `?lat=${bundle?.area.lat2}&lon=${bundle?.area.lon2}`;
        setState(
          saved && sameArea
            ? { envelope: saved, loading: false, offline: true }
            : { envelope: null, loading: false, offline: !navigator.onLine },
        );
      }
      setNow(Date.now());
    }
    load();
    const refresh = setInterval(load, refreshMs);
    const tick = setInterval(() => setNow(Date.now()), 60e3);
    addEventListener("online", load);
    addEventListener("offline", load);
    return () => {
      abort?.abort();
      clearInterval(refresh);
      clearInterval(tick);
      removeEventListener("online", load);
      removeEventListener("offline", load);
    };
  }, [feed, query, refreshMs, enabled]);
  return { ...state, now };
}

export function minutesAgo(iso, now) {
  return Math.max(0, Math.round((now - Date.parse(iso)) / 60e3));
}

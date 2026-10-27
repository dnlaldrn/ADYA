import { useEffect, useState } from "react";

// Fetches one live envelope and refreshes it; an unreachable API means unavailable, never ok.
export function useLiveFeed(feed, refreshMs = 10 * 60e3) {
  const [state, setState] = useState({ envelope: null, loading: true });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let abort;
    async function load() {
      abort?.abort();
      abort = new AbortController();
      try {
        const response = await fetch(`/api/live/${feed}`, {
          signal: abort.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`Live feed ${response.status}`);
        setState({ envelope: await response.json(), loading: false });
      } catch (error) {
        if (error.name !== "AbortError")
          setState({ envelope: null, loading: false });
      }
      setNow(Date.now());
    }
    load();
    const refresh = setInterval(load, refreshMs);
    const tick = setInterval(() => setNow(Date.now()), 60e3);
    return () => {
      abort?.abort();
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [feed, refreshMs]);
  return { ...state, now };
}

export function minutesAgo(iso, now) {
  return Math.max(0, Math.round((now - Date.parse(iso)) / 60e3));
}

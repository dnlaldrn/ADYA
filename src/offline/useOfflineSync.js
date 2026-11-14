import { useCallback, useEffect, useRef, useState } from "react";
import { offlineStore, offlineSupported } from "./offlineStore";
import { syncOffline } from "./sync";

const everyMs = 30 * 60e3;

// Keeps the offline copy current while online: on open, on reconnect, and every 30 minutes.
export function useOfflineSync(location, session, batangas = null, municipalityId = null, areaChecked = true) {
  // Dev mode has no service worker, so a saved copy could never be served there.
  const supported = import.meta.env.PROD && offlineSupported();
  const [state, setState] = useState({
    online: navigator.onLine,
    bundle: null,
    syncing: false,
    failed: false,
    justReconnected: false,
  });
  const running = useRef(false),
    latest = useRef({ location, session, batangas, municipalityId });
  useEffect(() => {
    latest.current = { location, session, batangas, municipalityId };
  }, [location, session, batangas, municipalityId]);

  const sync = useCallback(async () => {
    const { location, session, batangas, municipalityId } = latest.current;
    if (!supported || running.current || !navigator.onLine || !location) return;
    running.current = true;
    setState((s) => ({ ...s, syncing: true, failed: false }));
    try {
      navigator.storage?.persist?.().catch(() => {});
      const bundle = await syncOffline(
        {
          location,
          release: session?.release,
          assessment: session?.phase === "ready" ? session.assessment : null,
          batangas,
          municipalityId,
        },
        { store: offlineStore },
      );
      setState((s) => ({ ...s, bundle, syncing: false }));
    } catch (error) {
      console.warn(
        "ADYA offline save failed; keeping the previous copy.",
        error,
      );
      setState((s) => ({ ...s, syncing: false, failed: true }));
    } finally {
      running.current = false;
    }
  }, [supported]);

  useEffect(() => {
    if (!supported) return;
    offlineStore
      .get()
      .then((bundle) =>
        setState((s) => ({ ...s, bundle: s.bundle ?? bundle })),
      );
    const online = () => {
      setState((s) => ({ ...s, online: true, justReconnected: true }));
      sync();
    };
    const offline = () =>
      setState((s) => ({ ...s, online: false, justReconnected: false }));
    addEventListener("online", online);
    addEventListener("offline", offline);
    const timer = setInterval(sync, everyMs);
    return () => {
      removeEventListener("online", online);
      removeEventListener("offline", offline);
      clearInterval(timer);
    };
  }, [supported, sync]);

  // Sync once the assessment and the town lookup settle for this place, so the saved copy includes both.
  const settled = session && !session.phase.startsWith("loading") && areaChecked;
  useEffect(() => {
    if (settled) sync();
  }, [settled, location?.lat, location?.lon, sync]);

  async function clear() {
    await offlineStore.clear();
    setState((s) => ({ ...s, bundle: null, failed: false }));
  }
  return { ...state, supported, clear, sync };
}

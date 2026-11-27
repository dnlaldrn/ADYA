import { useCallback, useEffect, useRef, useState } from "react";
import { offlineStore, offlineSupported } from "./offlineStore";
import { syncOffline } from "./sync";

const everyMs = 30 * 60e3;

// Keeps the offline copy current while online: on open, on reconnect, and every 30 minutes.
export function useOfflineSync(location, session, batangas = null, municipalityId = null, areaChecked = true, facilityState = null) {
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
    saveTask = useRef(null),
    deleted = useRef(false),
    latest = useRef({ location, session, batangas, municipalityId, facilityState });
  useEffect(() => {
    deleted.current = false;
  }, [location?.lat, location?.lon]);
  useEffect(() => {
    latest.current = { location, session, batangas, municipalityId, facilityState };
  }, [location, session, batangas, municipalityId, facilityState]);

  const sync = useCallback(async () => {
    const { location, session, batangas, municipalityId, facilityState } = latest.current;
    if (!supported || running.current || deleted.current || !navigator.onLine || !location || facilityState?.status === "loading") return;
    running.current = true;
    setState((s) => ({ ...s, syncing: true, failed: false }));
    try {
      navigator.storage?.persist?.().catch(() => {});
      saveTask.current = syncOffline(
        {
          location,
          release: session?.release,
          assessment: session?.phase === "ready" ? session.assessment : null,
          batangas,
          municipalityId,
          facilityState,
        },
        { store: offlineStore },
      );
      const bundle = await saveTask.current;
      if (deleted.current) return;
      setState((s) => ({ ...s, bundle, syncing: false }));
    } catch (error) {
      if (deleted.current) return;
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
  const settled = session && !session.phase.startsWith("loading") && areaChecked && facilityState?.status !== "loading";
  useEffect(() => {
    if (settled) sync();
  }, [settled, location?.lat, location?.lon, facilityState?.fetchedAt, state.online, sync]);

  async function clear() {
    deleted.current = true;
    // Finish any in-flight write before deleting, so it cannot recreate the copy.
    await saveTask.current?.catch(() => {});
    await offlineStore.clear();
    setState((s) => ({ ...s, bundle: null, syncing: false, failed: false }));
  }
  return { ...state, supported, clear, sync };
}

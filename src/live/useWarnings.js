import { useEffect, useState } from "react";
import { useLiveFeed } from "./useLiveFeed";
import { matchAlerts, isExpired } from "../../shared/warnings-match.mjs";
import { reverseArea } from "../resident/hotlines";
import { offlineStore } from "../offline/offlineStore";
import { roundPoint } from "../../server/live/forecast.mjs";

// One Photon lookup per rounded area, shared by the header badge and the live page.
const provinceLookups = new Map();

// PAGASA alerts grouped for the resident. Province check: online Photon lookup on the rounded
// point; offline, the flag saved with the area. Unknown stays null (never assumed outside).
export function useWarnings(location) {
  const area = location ? roundPoint(location.lat, location.lon) : null;
  const key = area ? `${area.lat2},${area.lon2}` : "";
  const feed = useLiveFeed("warnings", "", 5 * 60e3);
  const [province, setProvince] = useState({ key: "", batangas: null });
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const [lat2, lon2] = key.split(",").map(Number);
    if (!provinceLookups.has(key)) {
      if (provinceLookups.size >= 20)
        provinceLookups.delete(provinceLookups.keys().next().value);
      provinceLookups.set(
        key,
        reverseArea({ lat: lat2, lon: lon2 }).then((result) => result.batangas),
      );
    }
    provinceLookups
      .get(key)
      .catch(async () => {
        provinceLookups.delete(key); // retry on the next mount, e.g. after reconnecting
        const bundle = await offlineStore.get();
        return bundle?.area.lat2 === lat2 && bundle?.area.lon2 === lon2
          ? (bundle.area.batangas ?? null)
          : null;
      })
      .then((batangas) => {
        if (!controller.signal.aborted) setProvince({ key, batangas });
      });
    return () => controller.abort();
  }, [key]);
  const batangas = province.key === key ? province.batangas : null;
  const usable = feed.envelope && feed.envelope.status !== "unavailable";
  const groups = matchAlerts(usable ? feed.envelope.data.alerts : [], {
    area,
    batangas,
  });
  const active = groups.yours.filter(
    (alert) => !alert.ended && !isExpired(alert, feed.now),
  ).length;
  return { ...feed, area, batangas, groups, active };
}

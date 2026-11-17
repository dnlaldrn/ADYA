import { useEffect, useState } from "react";
import { useLiveFeed } from "./useLiveFeed";
import { matchAlerts, isExpired } from "../../shared/warnings-match.mjs";
import { reverseArea } from "../resident/hotlines";
import { offlineStore } from "../offline/offlineStore";
import { roundPoint } from "../../server/live/forecast.mjs";
import directory from "../../data/hotlines/batangas.json";

// One Photon lookup per rounded area, shared by the header badge and the live page.
const provinceLookups = new Map();
const unknown = { batangas: null, municipalityId: null };

// PAGASA alerts grouped for the resident. Province (and town, for Scout's hotlines) check: online
// Photon lookup on the rounded point; offline, the values saved with the area. Unknown stays null (never assumed outside).
export function useWarnings(location) {
  const area = location ? roundPoint(location.lat, location.lon) : null;
  const key = area ? `${area.lat2},${area.lon2}` : "";
  const feed = useLiveFeed("warnings", "", 5 * 60e3);
  const [province, setProvince] = useState({ key: "", ...unknown });
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const [lat2, lon2] = key.split(",").map(Number);
    if (!provinceLookups.has(key)) {
      if (provinceLookups.size >= 20)
        provinceLookups.delete(provinceLookups.keys().next().value);
      provinceLookups.set(
        key,
        reverseArea({ lat: lat2, lon: lon2 }, directory.municipalities),
      );
    }
    provinceLookups
      .get(key)
      .catch(async () => {
        provinceLookups.delete(key); // retry on the next mount, e.g. after reconnecting
        const bundle = await offlineStore.get();
        return bundle?.area.lat2 === lat2 && bundle?.area.lon2 === lon2
          ? bundle.area
          : unknown;
      })
      .then(({ batangas = null, municipalityId = null }) => {
        if (!controller.signal.aborted)
          setProvince({ key, batangas, municipalityId });
      });
    return () => controller.abort();
  }, [key]);
  const { batangas, municipalityId } = province.key === key ? province : unknown;
  const usable = feed.envelope && feed.envelope.status !== "unavailable";
  const groups = matchAlerts(usable ? feed.envelope.data.alerts : [], {
    area,
    batangas,
  });
  const active = groups.yours.filter(
    (alert) => !alert.ended && !isExpired(alert, feed.now),
  ).length;
  // False while the lookup for this area is still pending (it settles as found or unknown).
  const areaChecked = province.key === key;
  return { ...feed, area, batangas, municipalityId, areaChecked, groups, active };
}

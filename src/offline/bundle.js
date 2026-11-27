import { localDate } from "../../shared/forecast-day.mjs";
// Version 2: hazards nest scenario packages/results; version 1 bundles are discarded.
export const bundleVersion = 2;
export const tileCachePrefix = "adya-tiles-";

// Accept only a bundle this code wrote and fully understands; anything else is discarded.
export function readBundle(value) {
  if (
    value?.version !== bundleVersion ||
    typeof value.savedAt !== "string" ||
    Number.isNaN(Date.parse(value.savedAt)) ||
    !Number.isFinite(value.area?.lat2) ||
    !Number.isFinite(value.area?.lon2) ||
    typeof value.area?.placeName !== "string" ||
    typeof value.feeds !== "object" ||
    !value.feeds
  )
    return null;
  return value;
}

// Keeps the resident's exact pin so the offline view reopens where they dropped it; feeds stay keyed by the rounded area.
export function makeBundle({
  area,
  pin,
  placeName,
  feeds,
  release,
  assessment,
  facilities,
  tilesCache,
  mapsSaved,
  savedAt,
  batangas = null,
  municipalityId = null,
}) {
  return {
    version: bundleVersion,
    savedAt,
    // Province flag for offline warning matching (Batangas pilot rule) and the town for offline hotlines; null when unconfirmed.
    area: { lat2: area.lat2, lon2: area.lon2, placeName, batangas, municipalityId },
    pin: pin ? { lat: pin.lat, lon: pin.lon } : null,
    feeds,
    release: release ?? null,
    assessment: assessment ?? null,
    facilities: facilities ?? null,
    tilesCache: tilesCache ?? null,
    mapsSaved: Boolean(mapsSaved),
  };
}

// Short place label; a dropped pin's label is only coordinates, which the bundle keeps in `pin`.
export function placeNameOf(label) {
  const first = String(label ?? "")
    .split(",")[0]
    .trim();
  return first && !/\d+\.\d{3,}/.test(first)
    ? first.slice(0, 80)
    : "Saved area";
}

export { localDate };

// Past days are hidden; when nothing is left the forecast has expired.
export function remainingForecastDays(forecast, now) {
  const today = localDate(now, forecast?.data?.timezone ?? "Asia/Manila");
  return (forecast?.data?.days ?? []).filter((day) => day.date >= today);
}

// Today's slice of a forecast, in the forecast's own timezone. Older saved copies have no current or hourly values.
export function todayWeather(forecast, now) {
  const timeZone = forecast?.data?.timezone ?? "Asia/Manila";
  const today = localDate(now, timeZone);
  const { current, hours = [], days = [] } = forecast?.data ?? {};
  return {
    day: days.find((day) => day.date === today) ?? null,
    current: current?.time.startsWith(today) ? current : null,
    hours: hours.filter((hour) => hour.time.startsWith(today)),
    currentHour: `${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(now)}:00`,
  };
}

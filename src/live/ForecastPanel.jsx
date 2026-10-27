import { useLiveFeed } from "./useLiveFeed";
import { remainingForecastDays } from "../offline/bundle";

const fil = {
  "Clear sky": "Maaliwalas",
  "Mainly clear": "Halos maaliwalas",
  "Partly cloudy": "Bahagyang maulap",
  Overcast: "Makulimlim",
  Fog: "Hamog",
  "Rime fog": "Makapal na hamog",
  "Light drizzle": "Mahinang ambon",
  "Moderate drizzle": "Katamtamang ambon",
  "Dense drizzle": "Makapal na ambon",
  "Slight rain": "Mahinang ulan",
  "Moderate rain": "Katamtamang ulan",
  "Heavy rain": "Malakas na ulan",
  "Slight rain showers": "Mahinang pag-ulan",
  "Moderate rain showers": "Katamtamang pag-ulan",
  "Violent rain showers": "Napakalakas na pag-ulan",
  Thunderstorm: "Bagyong may kulog",
  "Thunderstorm with slight hail": "Bagyong may kulog at kaunting yelo",
  "Thunderstorm with heavy hail": "Bagyong may kulog at maraming yelo",
  Unknown: "Hindi alam",
};
const text = {
  en: {
    title: "14-day forecast",
    loading: "Loading forecast…",
    unavailable: "Forecast could not be checked.",
    expired: "Forecast expired. Connect to get a new one.",
    retrieved: (t) => `Retrieved ${t}`,
    offline: "you're offline",
    stale: "Stale",
    note: "A forecast, not an official warning. Follow PAGASA and local officials.",
    rain: "Rain",
  },
  fil: {
    title: "14 araw na forecast",
    loading: "Kinukuha ang forecast…",
    unavailable: "Hindi masuri ang forecast.",
    expired: "Lipas na ang forecast. Kumonekta para makakuha ng bago.",
    retrieved: (t) => `Nakuha ${t}`,
    offline: "offline ka",
    stale: "Luma na",
    note: "Forecast ito, hindi opisyal na babala. Sundin ang PAGASA at lokal na opisyal.",
    rain: "Ulan",
  },
};
const stamp = (iso, language) =>
  new Date(iso).toLocaleString(language === "fil" ? "fil-PH" : "en-PH", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const dayLabel = (date, language) =>
  new Date(`${date}T12:00:00+08:00`).toLocaleDateString(
    language === "fil" ? "fil-PH" : "en-PH",
    {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "Asia/Manila",
    },
  );
const value = (number, unit) =>
  number == null ? "–" : `${Math.round(number)}${unit}`;

export default function ForecastPanel({ area, language }) {
  const t = text[language] ?? text.en;
  const { envelope, loading, now, offline } = useLiveFeed(
    "forecast",
    `?lat=${area.lat2}&lon=${area.lon2}`,
    60 * 60e3,
  );
  const usable = envelope && envelope.status !== "unavailable";
  const days = usable ? remainingForecastDays(envelope, now) : [];
  return (
    <section
      className="live-forecast"
      aria-labelledby="live-forecast-title"
      data-status={
        loading
          ? "loading"
          : usable
            ? offline
              ? "offline"
              : envelope.status
            : "unavailable"
      }
    >
      <h2 id="live-forecast-title">{t.title}</h2>
      {loading ? (
        <p role="status">{t.loading}</p>
      ) : !usable ? (
        <p className="live-status-unavailable" role="status">
          {t.unavailable} Open-Meteo
        </p>
      ) : (
        <>
          <p className="live-forecast-source" role="status">
            {envelope.status === "stale" && !offline && (
              <strong className="live-stale">{t.stale} · </strong>
            )}
            {envelope.source.agency} ·{" "}
            {t.retrieved(stamp(envelope.issuedAt, language))}
            {offline && (
              <strong className="live-offline"> · {t.offline}</strong>
            )}
          </p>
          {days.length ? (
            <ol className="forecast-days">
              {days.map((day) => (
                <li key={day.date}>
                  <strong>{dayLabel(day.date, language)}</strong>
                  <span>
                    {language === "fil"
                      ? (fil[day.condition] ?? day.condition)
                      : day.condition}
                  </span>
                  <span>
                    {value(day.tempMax, "°")} / {value(day.tempMin, "°C")}
                  </span>
                  <span>
                    {t.rain} {value(day.rainMm, " mm")}
                    {day.rainChance != null && ` · ${day.rainChance}%`}
                  </span>
                  <span>{value(day.windMax, " km/h")}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="live-status-unavailable" role="status">
              {t.expired}
            </p>
          )}
          <p className="live-note">{t.note}</p>
        </>
      )}
    </section>
  );
}

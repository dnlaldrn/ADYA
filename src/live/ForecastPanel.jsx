import { useLiveFeed } from "./useLiveFeed";
import { remainingForecastDays } from "../offline/bundle";
import { conditionLabel, stamp, value } from "./weatherFormat";
import "./live-panels.css";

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
                    {conditionLabel(day.condition, language)}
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

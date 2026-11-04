import { useLiveFeed } from "./useLiveFeed";
import { todayWeather } from "../offline/bundle";
import { conditionLabel, stamp, value } from "./weatherFormat";

const text = {
  en: {
    title: "Today's weather",
    loading: "Loading today's weather…",
    unavailable: "Today's weather could not be checked.",
    retrieved: (t) => `Retrieved ${t}`,
    offline: "you're offline",
    stale: "Stale",
    asOf: (t) => `As of ${t}`,
    noCurrent: "Current conditions are not available.",
    noHours: "An hourly breakdown is not available for today.",
    temp: "Temperature",
    feels: "Feels like",
    humidity: "Humidity",
    wind: "Wind",
    rainNow: "Rain now",
    highLow: "High / low",
    rainChance: "Chance of rain",
    hourly: "Hour by hour",
    time: "Time",
    weather: "Weather",
    rain: "Rain",
    note: "Times use the 24-hour clock, Philippine time. Model estimates, not station readings or an official warning.",
  },
  fil: {
    title: "Panahon ngayon",
    loading: "Kinukuha ang panahon ngayon…",
    unavailable: "Hindi masuri ang panahon ngayon.",
    retrieved: (t) => `Nakuha ${t}`,
    offline: "offline ka",
    stale: "Luma na",
    asOf: (t) => `Noong ${t}`,
    noCurrent: "Walang kasalukuyang kalagayan ng panahon.",
    noHours: "Walang detalye bawat oras para sa araw na ito.",
    temp: "Temperatura",
    feels: "Pakiramdam",
    humidity: "Halumigmig",
    wind: "Hangin",
    rainNow: "Ulan ngayon",
    highLow: "Pinakamataas / pinakamababa",
    rainChance: "Tsansa ng ulan",
    hourly: "Bawat oras",
    time: "Oras",
    weather: "Panahon",
    rain: "Ulan",
    note: "Gumagamit ng 24-oras na orasan, oras sa Pilipinas. Mga tantiya ng modelo, hindi basa ng istasyon o opisyal na babala.",
  },
};
const clock = (localTime) => localTime.slice(11, 16); // Provider times are already Philippine local time.
const millimetres = (number) =>
  number == null ? "–" : `${number.toFixed(1)} mm`;

export default function TodayPanel({ area, language }) {
  const t = text[language] ?? text.en;
  const { envelope, loading, now, offline } = useLiveFeed(
    "forecast",
    `?lat=${area.lat2}&lon=${area.lon2}`,
    60 * 60e3,
  );
  const usable = envelope && envelope.status !== "unavailable";
  const { day, current, hours, currentHour } = usable
    ? todayWeather(envelope, now)
    : {};
  const facts = [
    current && [t.temp, value(current.temp, "°C")],
    current && [t.feels, value(current.feelsLike, "°C")],
    current && [t.humidity, value(current.humidity, "%")],
    current && [t.wind, value(current.wind, " km/h")],
    current && [t.rainNow, millimetres(current.rainMm)],
    day && [
      t.highLow,
      `${value(day.tempMax, "°")} / ${value(day.tempMin, "°C")}`,
    ],
    day && [t.rainChance, value(day.rainChance, "%")],
  ].filter(Boolean);
  return (
    <section
      className="live-today"
      aria-labelledby="live-today-title"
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
      <h2 id="live-today-title">{t.title}</h2>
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
          {current ? (
            <p className="today-now">
              <strong>{conditionLabel(current.condition, language)}</strong>
              <span>{t.asOf(clock(current.time))}</span>
            </p>
          ) : (
            <p className="live-status-unavailable" role="status">
              {t.noCurrent}
            </p>
          )}
          {facts.length > 0 && (
            <dl className="today-facts">
              {facts.map(([label, reading]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{reading}</dd>
                </div>
              ))}
            </dl>
          )}
          {hours.length ? (
            // Focusable so keyboard users can scroll the 24 rows.
            <div
              className="today-hours"
              tabIndex={0}
              role="region"
              aria-label={t.hourly}
            >
              <table>
                <caption>{t.hourly}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t.time}</th>
                    <th scope="col">{t.weather}</th>
                    <th scope="col">{t.temp}</th>
                    <th scope="col">{t.rain}</th>
                    <th scope="col">{t.wind}</th>
                  </tr>
                </thead>
                <tbody>
                  {hours.map((hour) => (
                    <tr
                      key={hour.time}
                      aria-current={
                        clock(hour.time) === currentHour ? "time" : undefined
                      }
                    >
                      <th scope="row">{clock(hour.time)}</th>
                      <td>{conditionLabel(hour.condition, language)}</td>
                      <td>{value(hour.temp, "°C")}</td>
                      <td>
                        {millimetres(hour.rainMm)}
                        {hour.rainChance != null && ` · ${hour.rainChance}%`}
                      </td>
                      <td>{value(hour.wind, " km/h")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="live-status-unavailable" role="status">
              {t.noHours}
            </p>
          )}
          <p className="live-note">{t.note}</p>
        </>
      )}
    </section>
  );
}

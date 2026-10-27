import { minutesAgo } from "./useLiveFeed";

const text = {
  en: {
    title: "Rainfall (satellite estimate)",
    toggle: "Show rainfall on the map",
    loading: "Checking the newest rainfall estimate…",
    unavailable: "Rainfall estimate could not be checked.",
    tilesFailed: "Rainfall map images could not be loaded.",
    window: (t) => `30-min average from ${t}`,
    ago: (h) => `${h} h ago`,
    stale: "Stale",
    offline: "you're offline",
    yourArea: "Your area",
    rain: (range) => `${range} mm/h`,
    below: "Less than 0.1 mm/h · no significant rain detected",
    nodata: "No satellite estimate for this spot",
    pointFailed: "The reading for your area could not be checked.",
    legend:
      "Rain rate colour key, from 0.1 mm/h (green) to over 50 mm/h (dark red)",
    note: "Observed by satellite about 5–6 hours ago. Estimates can miss or misplace rain. This is not a warning.",
  },
  fil: {
    title: "Ulan (tantiya ng satellite)",
    toggle: "Ipakita ang ulan sa mapa",
    loading: "Sinusuri ang pinakabagong tantiya ng ulan…",
    unavailable: "Hindi masuri ang tantiya ng ulan.",
    tilesFailed: "Hindi ma-load ang mga larawan ng ulan sa mapa.",
    window: (t) => `30-minutong average mula ${t}`,
    ago: (h) => `${h} oras ang nakalipas`,
    stale: "Luma na",
    offline: "offline ka",
    yourArea: "Iyong lugar",
    rain: (range) => `${range} mm/oras`,
    below: "Mas mababa sa 0.1 mm/oras · walang malaking ulan na natukoy",
    nodata: "Walang tantiya ng satellite para sa lugar na ito",
    pointFailed: "Hindi masuri ang pagbasa para sa iyong lugar.",
    legend:
      "Susi ng kulay ng ulan, mula 0.1 mm/oras (berde) hanggang higit 50 mm/oras (madilim na pula)",
    note: "Naobserbahan ng satellite mga 5–6 na oras na ang nakalipas. Maaaring hindi tumpak ang tantiya. Hindi ito babala.",
  },
};
const clock = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const amount = (n) => (n < 1 ? n.toFixed(2) : n.toFixed(1));

function describeReading(point, t) {
  if (!point) return t.pointFailed;
  if (point.state === "nodata") return t.nodata;
  if (point.state === "below") return t.below;
  return t.rain(
    point.max == null
      ? `≥ ${amount(point.min)}`
      : `${amount(point.min)}–${amount(point.max)}`,
  );
}

export default function RainfallPanel({
  feed,
  area,
  showRain,
  onToggle,
  tilesFailed,
  language,
}) {
  const t = text[language] ?? text.en;
  const { envelope, loading, now, offline } = feed;
  const usable = envelope && envelope.status !== "unavailable";
  const time = usable ? envelope.data.times.at(-1) : null;
  return (
    <section
      className="live-rain"
      aria-labelledby="live-rain-title"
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
      <h2 id="live-rain-title">{t.title}</h2>
      {loading && <p role="status">{t.loading}</p>}
      {!loading && !usable && (
        <p className="live-status-unavailable" role="status">
          {t.unavailable}
        </p>
      )}
      {usable && (
        <>
          <label className="live-toggle">
            <input
              type="checkbox"
              checked={showRain}
              onChange={(event) => onToggle(event.target.checked)}
            />
            {t.toggle}
          </label>
          <p className="live-forecast-source" role="status">
            {envelope.status === "stale" && !offline && (
              <strong className="live-stale">{t.stale} · </strong>
            )}
            {t.window(clock(time))}
            {offline ? (
              <strong className="live-offline"> · {t.offline}</strong>
            ) : (
              ` · ${t.ago(Math.round(minutesAgo(time, now) / 60))}`
            )}
          </p>
          {showRain && tilesFailed && (
            <p className="live-status-unavailable" role="status">
              {t.tilesFailed}
            </p>
          )}
          {showRain && (
            <img
              className="live-legend"
              src={envelope.data.legend}
              alt={t.legend}
              width="378"
              height="86"
            />
          )}
          {area && (
            <p
              className="live-reading"
              data-state={envelope.data.point?.state ?? "failed"}
            >
              <span>{t.yourArea}</span>
              <strong>{describeReading(envelope.data.point, t)}</strong>
            </p>
          )}
          <p className="live-note">{t.note}</p>
        </>
      )}
    </section>
  );
}

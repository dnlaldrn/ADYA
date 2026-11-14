import DuckCharacter from "../components/DuckCharacter";

// Dev only: ?duck=clear|drizzle|heavyRain|thunderstorm|phone previews an outfit.
const forced = import.meta.env.DEV
  ? new URLSearchParams(window.location.search).get("duck")
  : null;

export default function ScoutCharacter({ size = 44, weather = null }) {
  return (
    <span
      className="scout-character"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <DuckCharacter size={size} weather={forced ?? weather} />
    </span>
  );
}

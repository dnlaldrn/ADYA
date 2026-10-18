import DuckCharacter from "../components/Duck/Duckcharacter";

export default function ScoutCharacter({ size = 44 }) {
  return (
    <span
      className="scout-character"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <DuckCharacter size={size} />
    </span>
  );
}

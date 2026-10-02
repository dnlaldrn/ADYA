import { useState } from "react";
import DuckCharacter from "../components/Duck/Duckcharacter";
import "./DirectionPage.css";

export default function DirectionPage({ location, onSubmit }) {
  const [to, setTo] = useState("");

  const submit = (e) => {
    e.preventDefault();
    if (!to.trim()) return;
    onSubmit?.({ from: location, to: to.trim() });
  };

  return (
    <main className="dir-page  ">
      <div className="dir-stack">
      <DuckCharacter size={280} />
      <form className="dir-form" onSubmit={submit}>
        {location?.label && <p className="dir-from">From: {location.label}</p>}
        <div className="dir-row">
          <input
            autoFocus
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="Where to?"
            aria-label="Destination"
          />
          <button type="submit">Get directions</button>
        </div>
      </form>
      </div>
    </main>
  );
}
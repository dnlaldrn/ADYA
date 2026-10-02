import { useState } from "react";
import EarthHero from "./components/Earth/Earthhero";
import CloudTransition from "./components/Clouds/Cloudtransition";
import DirectionPage from "./pages/Directionpage";

export default function App() {
  const [phase, setPhase] = useState("globe"); // globe -> zoom -> page
  const [loc, setLoc] = useState(null);

  if (phase === "page") {
    return (
      <DirectionPage
        location={loc}
        onSubmit={({ from, to }) =>
          window.open(
            `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lon}&destination=${encodeURIComponent(to)}`,
            "_blank"
          )
        }
      />
    );
  }

  return (
    <>
      <EarthHero
        title="ADYA"
        onLocated={(l) => {
          setLoc(l);
          setPhase("zoom");
        }}
      />
      <CloudTransition active={phase === "zoom"} onDone={() => setPhase("page")} />
    </>
  );
}
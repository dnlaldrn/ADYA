import { useState } from "react";
import EarthHero from "./components/Earth/Earthhero";
import CloudTransition from "./components/Clouds/Cloudtransition";
// import DirectionPage from "./pages/Directionpage";
import Homepage from "./pages/Homepage";

export default function App() {
  const [phase, setPhase] = useState("globe"); // globe -> zoom -> page
  const [loc, setLoc] = useState(null);

    if (phase === "page") {
    return <Homepage location={loc} />;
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
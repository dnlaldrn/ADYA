import { lazy, Suspense, useState } from "react";
const demoEnabled =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === "true";
const DemoAssessment = demoEnabled
  ? lazy(() => import("./resident/demo/DemoAssessment"))
  : null;
const ResidentAssessment = lazy(() => import("./resident/ResidentAssessment"));
const EarthHero = lazy(() => import("./components/Earth/Earthhero"));
const CloudTransition = lazy(
  () => import("./components/Clouds/Cloudtransition"),
);

export default function App() {
  const [location, setLocation] = useState(null);
  const [demoActive, setDemoActive] = useState(
    () =>
      demoEnabled && new URLSearchParams(window.location.search).has("demo"),
  );
  const [language, setLanguage] = useState("en");
  const [phase, setPhase] = useState("globe");
  const [selectionVersion, setSelectionVersion] = useState(0);
  function locate(nextLocation) {
    setLocation(nextLocation);
    setPhase(
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "assessment"
        : "zoom",
    );
  }
  function changeLocation(nextLocation) {
    setSelectionVersion((version) => version + 1);
    setDemoActive(false);
    window.history.replaceState(null, "", window.location.pathname);
    setLocation(nextLocation);
    setPhase("assessment");
  }
  return (
    <Suspense
      fallback={
        <div className="app-loading" role="status">
          Loading ADYA…
        </div>
      }
    >
      {demoEnabled && demoActive ? (
        <DemoAssessment
          language={language}
          onLanguage={setLanguage}
          onLocationChange={changeLocation}
        />
      ) : phase === "assessment" ? (
        <ResidentAssessment
          key={selectionVersion}
          location={location}
          language={language}
          onLanguage={setLanguage}
          onLocationChange={changeLocation}
          focusLocation={selectionVersion > 0}
        />
      ) : (
        <>
          <EarthHero onLocated={locate} />
          <CloudTransition
            active={phase === "zoom"}
            onDone={() => setPhase("assessment")}
          />
        </>
      )}
    </Suspense>
  );
}

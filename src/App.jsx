import { lazy, Suspense, useEffect, useState } from "react";
import { offlineStore } from "./offline/offlineStore";
const demoEnabled =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === "true";
const DemoAssessment = demoEnabled
  ? lazy(() => import("./resident/demo/DemoAssessment"))
  : null;
const ResidentAssessment = lazy(() => import("./resident/ResidentAssessment"));
const LiveWeatherPage = lazy(() => import("./live/LiveWeatherPage"));
const OfflineEmpty = lazy(() => import("./offline/OfflineEmpty"));
const EarthHero = lazy(() => import("./components/Earth/Earthhero"));
const CloudTransition = lazy(
  () => import("./components/Clouds/Cloudtransition"),
);
const liveRequested = () =>
  new URLSearchParams(window.location.search).has("live");

export default function App() {
  const [location, setLocation] = useState(null);
  const [demoActive, setDemoActive] = useState(
    () =>
      demoEnabled && new URLSearchParams(window.location.search).has("demo"),
  );
  const [live, setLive] = useState(liveRequested);
  const [language, setLanguage] = useState("en");
  const [phase, setPhase] = useState("globe");
  const [selectionVersion, setSelectionVersion] = useState(0);
  const [noOfflineCopy, setNoOfflineCopy] = useState(false);
  // Opening without signal goes straight to the saved area; search and the globe need a connection.
  useEffect(() => {
    if (navigator.onLine) return;
    offlineStore.get().then((bundle) => {
      if (!bundle) return setNoOfflineCopy(true);
      setLocation({
        lat: bundle.area.lat2,
        lon: bundle.area.lon2,
        label: bundle.area.placeName,
      });
      setPhase("assessment");
    });
  }, []);
  useEffect(() => {
    const sync = () => setLive(liveRequested());
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  function openLive() {
    window.history.pushState({ adyaLive: true }, "", "?live");
    setLive(true);
  }
  function closeLive() {
    if (window.history.state?.adyaLive) return window.history.back();
    window.history.replaceState(null, "", window.location.pathname);
    setLive(false);
  }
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
    setLive(false);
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
      {live && (
        // Own boundary: loading this page must not suspend (and reset) the hidden assessment.
        <Suspense
          fallback={
            <div className="app-loading" role="status">
              Loading ADYA…
            </div>
          }
        >
          <LiveWeatherPage
            location={phase === "assessment" ? location : null}
            language={language}
            onLanguage={setLanguage}
            onLocationChange={changeLocation}
            onBack={closeLive}
          />
        </Suspense>
      )}
      {demoEnabled && demoActive ? (
        !live && (
          <DemoAssessment
            language={language}
            onLanguage={setLanguage}
            onLocationChange={changeLocation}
          />
        )
      ) : phase === "assessment" ? (
        // Stays mounted while the live page is open so the pin and assessment survive.
        <div hidden={live} className="app-assessment">
          <ResidentAssessment
            key={selectionVersion}
            location={location}
            language={language}
            onLanguage={setLanguage}
            onLocationChange={changeLocation}
            focusLocation={selectionVersion > 0}
            onLive={openLive}
          />
        </div>
      ) : noOfflineCopy ? (
        <OfflineEmpty language={language} />
      ) : (
        !live && (
          <>
            <EarthHero onLocated={locate} />
            <CloudTransition
              active={phase === "zoom"}
              onDone={() => setPhase("assessment")}
            />
          </>
        )
      )}
    </Suspense>
  );
}

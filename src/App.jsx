import { lazy, Suspense, useEffect, useState } from "react";
import { offlineStore } from "./offline/offlineStore";
import EarthHeroSkeleton from "./components/EarthHeroSkeleton";
const demoEnabled =
  import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === "true";
const DemoAssessment = demoEnabled
  ? lazy(() => import("./resident/demo/DemoAssessment"))
  : null;
const loadAssessment = () => import("./resident/ResidentAssessment");
const ResidentAssessment = lazy(loadAssessment);
const LiveWeatherPage = lazy(() => import("./live/LiveWeatherPage"));
const loadOfflineEmpty = () => import("./offline/OfflineEmpty");
const OfflineEmpty = lazy(loadOfflineEmpty);
const loadEarth = () => import("./components/EarthHero");
const EarthHero = lazy(loadEarth);
const CloudTransition = lazy(() => import("./components/CloudTransition"));
// Effects inside a Suspense boundary only run once its content has committed.
function OnReady({ onReady }) {
  useEffect(() => onReady(), [onReady]);
  return null;
}
const liveRequested = () =>
  new URLSearchParams(window.location.search).has("live");
// navigator.onLine stays true on Wi-Fi without internet; only a JSON answer from the API counts.
// Builds only, like offline saving: in dev the API may be absent on purpose.
async function apiReachable(signal) {
  if (!import.meta.env.PROD) return true;
  try {
    const response = await fetch("/api/health", {
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    });
    return response.ok && (await response.json()).ok === true;
  } catch {
    return false;
  }
}

export default function App() {
  const [location, setLocation] = useState(null);
  const [demoActive, setDemoActive] = useState(
    () =>
      demoEnabled && new URLSearchParams(window.location.search).has("demo"),
  );
  const [live, setLive] = useState(liveRequested);
  const [language, setLanguage] = useState("en");
  // checking → globe → zoom → assessment online; offline → assessment (saved area) or empty.
  // The globe and its cloud transition need a connection, so offline they are never shown.
  const [phase, setPhase] = useState(() =>
    navigator.onLine ? "checking" : "offline",
  );
  const [selectionVersion, setSelectionVersion] = useState(0);
  const [clouds, setClouds] = useState(false);
  useEffect(() => {
    if (phase === "checking") {
      const controller = new AbortController();
      loadEarth().catch(() => {}); // head start only; lazy() loads it again when shown
      apiReachable(controller.signal).then((ok) => {
        if (!controller.signal.aborted) setPhase(ok ? "globe" : "offline");
      });
      return () => controller.abort();
    }
    if (phase === "offline") {
      let active = true;
      offlineStore.get().then((bundle) => {
        if (!active) return;
        if (!bundle) return setPhase("empty");
        // Copies saved before the exact pin was kept only have the rounded area.
        setLocation({
          lat: bundle.pin?.lat ?? bundle.area.lat2,
          lon: bundle.pin?.lon ?? bundle.area.lon2,
          label: bundle.area.placeName,
        });
        setPhase("assessment");
      });
      return () => {
        active = false;
      };
    }
    // Losing the connection on the globe opens the saved area; getting it back leaves the empty state.
    // A first visit has no service worker yet, so load the offline view while the network is still up.
    if (phase === "globe") loadOfflineEmpty().catch(() => {});
    const [event, nextPhase] =
      phase === "globe"
        ? ["offline", "offline"]
        : phase === "empty"
          ? ["online", "checking"]
          : [];
    if (!event) return;
    const change = () => setPhase(nextPhase);
    addEventListener(event, change);
    return () => removeEventListener(event, change);
  }, [phase]);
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
    loadAssessment();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return setPhase("assessment");
    setClouds(true);
    setPhase("zoom");
  }
  function hideClouds() {
    setClouds(false);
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
      {live && phase !== "assessment" && (
        // Own boundary: keeps this no-location page from suspending the rest of the app.
        <Suspense
          fallback={
            <div className="app-loading" role="status">
              Loading ADYA…
            </div>
          }
        >
          <LiveWeatherPage
            language={language}
            onLanguage={setLanguage}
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
        <div className="app-assessment">
          {/* Own boundary: while it loads the clouds keep covering the page instead of a loading screen. */}
          <Suspense
            fallback={
              clouds ? null : (
                <div className="app-loading" role="status">
                  Loading ADYA…
                </div>
              )
            }
          >
            <ResidentAssessment
              key={selectionVersion}
              location={location}
              language={language}
              onLanguage={setLanguage}
              onLocationChange={changeLocation}
              focusLocation={selectionVersion > 0}
              live={live}
              onLive={openLive}
              onCloseLive={closeLive}
            />
            <OnReady onReady={hideClouds} />
          </Suspense>
        </div>
      ) : phase === "empty" ? (
        <OfflineEmpty language={language} onLanguage={setLanguage} />
      ) : phase === "offline" ? (
        <div className="app-loading" role="status">
          Loading ADYA…
        </div>
      ) : (
        !live &&
        (phase === "checking" ? (
          <EarthHeroSkeleton />
        ) : (
          <Suspense fallback={<EarthHeroSkeleton />}>
            <EarthHero onLocated={locate} />
          </Suspense>
        ))
      )}
      {clouds && (
        <Suspense fallback={null}>
          <CloudTransition active onDone={() => setPhase("assessment")} />
        </Suspense>
      )}
    </Suspense>
  );
}

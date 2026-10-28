import useCriticalFacilities from "./useCriticalFacilities";
import { useEffect, useRef, useState } from "react";
import ResidentMap from "./ResidentMap";
import AssessmentPanel from "./AssessmentPanel";
import Icon from "./Icon";
import { initialLayers, setHazardLayer } from "./assessment";
import HeaderLocation from "./HeaderLocation";
import "./resident.css";
import { useHazardAssessment } from "./useHazardAssessment";
import { useOfflineSync } from "../offline/useOfflineSync";
import OfflineStatus from "../offline/OfflineStatus";
import { useWarnings } from "../live/useWarnings";

export function ResidentHeader({
  location,
  language,
  onLanguage,
  onLocationChange,
  focusLocation = false,
  onLive,
  offline,
  warningCount = 0,
}) {
  const information = useRef(null);
  const [informationPage, setInformationPage] = useState("about");
  const labels =
    language === "fil"
      ? { about: "Tungkol", contact: "Kontak", close: "Isara" }
      : { about: "About", contact: "Contact", close: "Close" };
  useEffect(() => {
    document.documentElement.lang = language === "fil" ? "fil" : "en";
  }, [language]);
  return (
    <header className="resident-header">
      <div className="resident-brand">
        <span className="adya-wordmark">ADYA</span>
        <span className="brand-description">
          Disaster insights
          <br />
          for safer communities
        </span>
      </div>
      <div className="header-location">
        {location && (
          <HeaderLocation
            location={location}
            language={language}
            onLocationChange={onLocationChange}
            focusOnMount={focusLocation}
          />
        )}
      </div>
      {offline && <OfflineStatus offline={offline} language={language} />}
      <nav
        className="header-information"
        aria-label={language === "fil" ? "Impormasyon" : "Information"}
      >
        {onLive && (
          <button type="button" className="header-live" onClick={onLive}>
            {language === "fil" ? "Live na panahon" : "Live weather"}
            {warningCount > 0 && (
              <span className="header-warning-badge">
                {language === "fil"
                  ? ` · ${warningCount} babala`
                  : ` · ${warningCount} warning${warningCount > 1 ? "s" : ""}`}
              </span>
            )}
          </button>
        )}
        {["about", "contact"].map((page) => (
          <button
            key={page}
            type="button"
            aria-haspopup="dialog"
            aria-controls="header-information-dialog"
            onClick={() => {
              setInformationPage(page);
              information.current.showModal();
            }}
          >
            {labels[page]}
          </button>
        ))}
      </nav>
      <nav className="language-switch" aria-label="Interface language">
        <button
          lang="en"
          aria-pressed={language === "en"}
          onClick={() => onLanguage("en")}
        >
          English
        </button>
        <span aria-hidden="true">|</span>
        <button
          lang="fil"
          aria-pressed={language === "fil"}
          onClick={() => onLanguage("fil")}
        >
          Filipino
        </button>
      </nav>
      <dialog
        ref={information}
        id="header-information-dialog"
        className="header-information-dialog"
        aria-labelledby="header-information-title"
      >
        <h2 id="header-information-title">{labels[informationPage]}</h2>
        <form method="dialog">
          <button autoFocus>{labels.close}</button>
        </form>
      </dialog>
    </header>
  );
}

export default function ResidentAssessment({
  location,
  language,
  onLanguage,
  onLocationChange,
  focusLocation,
  onLive,
}) {
  const facilityState = useCriticalFacilities(location);
  const { session, retry, refresh } = useHazardAssessment(location);
  const warnings = useWarnings(location);
  const offline = useOfflineSync(location, session, warnings.batangas);
  const [layers, setLayers] = useState(initialLayers);
  const [assessmentOpen, setAssessmentOpen] = useState(true);
  const assessmentToggleLabel =
    language === "fil"
      ? assessmentOpen
        ? "Itago ang assessment"
        : "Ipakita ang assessment"
      : assessmentOpen
        ? "Hide assessment"
        : "Show assessment";
  function onLayerChange(id, enabled) {
    setLayers((current) => setHazardLayer(current, id, enabled));
  }
  return (
    <div className="resident-app">
      <a href="#resident-assessment" className="skip-link">
        Skip to assessment
      </a>
      <ResidentHeader
        location={location}
        language={language}
        onLanguage={onLanguage}
        onLocationChange={onLocationChange}
        focusLocation={focusLocation}
        onLive={onLive}
        offline={offline}
        warningCount={warnings.active}
      />
      <main
        className={`resident-workspace${assessmentOpen ? "" : " assessment-hidden"}`}
        id="resident-assessment"
      >
        <button
          className="assessment-toggle"
          aria-label={assessmentToggleLabel}
          title={assessmentToggleLabel}
          aria-expanded={assessmentOpen}
          aria-controls="assessment-panel-container"
          onClick={() => setAssessmentOpen((open) => !open)}
        >
          <Icon
            name="chevron"
            size={21}
            className={assessmentOpen ? "point-right" : "point-left"}
          />
        </button>
        <ResidentMap
          facilityState={facilityState}
          location={location}
          onLocationChange={onLocationChange}
          release={session.release}
          layers={layers}
          onLayerChange={onLayerChange}
          language={language}
        />
        <div
          className="assessment-panel-slot"
          id="assessment-panel-container"
          aria-hidden={!assessmentOpen}
          inert={!assessmentOpen}
        >
          <div className="assessment-panel-content">
            <AssessmentPanel
              facilityState={facilityState}
              language={language}
              location={location}
              session={session}
              onRetry={retry}
              onRefresh={refresh}
              batangas={warnings.batangas}
              onLive={onLive}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

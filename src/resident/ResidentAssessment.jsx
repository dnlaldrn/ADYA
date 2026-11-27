import useCriticalFacilities from "./useCriticalFacilities";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import ResidentMap from "./ResidentMap";
import AssessmentPanel from "./AssessmentPanel";
import Icon from "./Icon";
import { initialLayers, setHazardLayer } from "./assessment";
import HeaderLocation from "./HeaderLocation";
import HotlineDirectory from "./HotlineDirectory";
import EmailAlerts from "./EmailAlerts";
import ContactForm from "./ContactForm";
import AboutAdya from "./AboutAdya";
import "./resident.css";
import "./adya-app.css";
import { useHazardAssessment } from "./useHazardAssessment";
import { useOfflineSync } from "../offline/useOfflineSync";
import OfflineStatus from "../offline/OfflineStatus";
import { useWarnings } from "../live/useWarnings";
import { useLiveFeed } from "../live/useLiveFeed";
import { roundPoint } from "../../server/live/forecast.mjs";
import adyaLogo from "../assets/adya-logo-full.png";
import adyaLogoDark from "../assets/adya-logo-full-dark.png";

const LiveCloudMap = lazy(() => import("../live/LiveCloudMap"));

export function ResidentHeader({
  location,
  language,
  onLanguage,
  onLocationChange,
  focusLocation = false,
  offline,
  floating = false,
}) {
  const information = useRef(null);
  const menu = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [informationPage, setInformationPage] = useState("about");
  const labels =
    language === "fil"
      ? {
          about: "Tungkol",
          contact: "Kontak",
          hotlines: "Mga hotline",
          alerts: "Mga LPA alert",
          alertsTitle: "Mga email alert sa LPA",
          close: "Isara",
        }
      : {
          about: "About",
          contact: "Contact",
          hotlines: "Hotlines",
          alerts: "LPA alerts",
          alertsTitle: "LPA email alerts",
          close: "Close",
        };
  useEffect(() => {
    document.documentElement.lang = language === "fil" ? "fil" : "en";
  }, [language]);
  useEffect(() => {
    const wide = matchMedia("(min-width: 761px)");
    const close = () => {
      if (wide.matches) menu.current?.hidePopover();
    };
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);
  function openInformation(page) {
    menu.current.hidePopover();
    setInformationPage(page);
    information.current.showModal();
  }
  return (
    <header className="resident-header">
      <div className="resident-brand">
        <img
          className="adya-wordmark"
          src={floating ? adyaLogoDark : adyaLogo}
          alt="ADYA"
        />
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
        {["about", "contact", "alerts", "hotlines"].map((page) => (
          <button
            key={page}
            className={page === "hotlines" ? "header-hotlines-button" : "header-secondary-link"}
            type="button"
            aria-haspopup="dialog"
            aria-controls="header-information-dialog"
            onClick={() => openInformation(page)}
          >
            {labels[page]}
          </button>
        ))}
        <button
          type="button"
          className="header-menu-toggle"
          popoverTarget="header-menu"
          aria-expanded={menuOpen}
          aria-controls="header-menu"
        >
          Menu
        </button>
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
      <div
        ref={menu}
        id="header-menu"
        className="header-menu-popover"
        popover="auto"
        onToggle={(event) => setMenuOpen(event.newState === "open")}
      >
        <nav aria-label={language === "fil" ? "Karagdagang impormasyon" : "More information"}>
          {["about", "contact", "alerts"].map((page) => (
            <button
              key={page}
              type="button"
              aria-haspopup="dialog"
              aria-controls="header-information-dialog"
              onClick={() => openInformation(page)}
            >
              {labels[page]}
            </button>
          ))}
        </nav>
        <nav className="language-switch" aria-label="Interface language">
          {[["en", "English"], ["fil", "Filipino"]].map(([code, label]) => (
            <button
              key={code}
              type="button"
              lang={code}
              aria-pressed={language === code}
              onClick={() => {
                onLanguage(code);
                menu.current.hidePopover();
              }}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
      <dialog
        ref={information}
        id="header-information-dialog"
        className={`header-information-dialog${informationPage === "hotlines" || informationPage === "about" ? " header-hotlines-dialog" : ""}`}
        aria-labelledby="header-information-title"
      >
        <div className="header-information-dialog-heading">
          <h2 id="header-information-title">{informationPage === "alerts" ? labels.alertsTitle : labels[informationPage]}</h2>
          <form method="dialog">
            <button autoFocus>{labels.close}</button>
          </form>
        </div>
        {informationPage === "hotlines" && (
          <HotlineDirectory location={location} language={language} />
        )}
        {informationPage === "about" && <AboutAdya language={language} />}
        {informationPage === "contact" && <ContactForm language={language} />}
        {informationPage === "alerts" && <EmailAlerts language={language} />}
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
  live,
  onLive,
  onCloseLive,
}) {
  const facilityState = useCriticalFacilities(location);
  const { session, retry, refresh } = useHazardAssessment(location);
  const warnings = useWarnings(location);
  const offline = useOfflineSync(
    location,
    session,
    warnings.batangas,
    warnings.municipalityId,
    warnings.areaChecked,
    facilityState,
  );
  const [layers, setLayers] = useState(initialLayers);
  const [assessmentOpen, setAssessmentOpen] = useState(true);
  const area = location ? roundPoint(location.lat, location.lon) : null;
  const rain = useLiveFeed(
    "rainfall",
    area ? `?lat=${area.lat2}&lon=${area.lon2}` : "",
    undefined,
    live,
  );
  const [showRain, setShowRain] = useState(false);
  const [rainFailed, setRainFailed] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() => innerWidth);
  useEffect(() => {
    const resize = () => setViewportWidth(innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const sheetInset =
    assessmentOpen && viewportWidth > 760
      ? Math.min(Math.max(360, viewportWidth * 0.3), 430) + 32
      : 0;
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
    <div
      className="resident-app adya-app"
      data-warning={warnings.active > 0 ? "active" : undefined}
    >
      <a href="#resident-assessment" className="skip-link">
        Skip to assessment
      </a>
      <ResidentHeader
        location={location}
        language={language}
        onLanguage={onLanguage}
        onLocationChange={onLocationChange}
        focusLocation={focusLocation}
        offline={offline}
        floating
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
          hidden={live}
          sheetInset={sheetInset}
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
              warnings={warnings}
              area={area}
              live={live}
              onLive={onLive}
              onCloseLive={onCloseLive}
              rain={rain}
              showRain={showRain}
              onToggleRain={setShowRain}
              rainFailed={rainFailed}
            />
          </div>
        </div>
        {live && (
          // After the panel in the DOM so warnings are read first; CSS order places it on the left.
          <Suspense fallback={<div className="live-clouds" />}>
            <LiveCloudMap
              language={language}
              rainEnvelope={rain.envelope}
              showRain={showRain}
              onRainFailed={setRainFailed}
              rightInset={sheetInset}
            />
          </Suspense>
        )}
      </main>
    </div>
  );
}

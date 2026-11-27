import { useState } from "react";
import Icon from "./Icon";
import { facilityIcons } from "./facilityIcons";
import ScoutCharacter from "./ScoutCharacter";
import { facilityRadiusKm } from "./mapFacilities";
import HotlineDirectory from "./HotlineDirectory";

export default function HazardSupport({
  title,
  location,
  language,
  headingRef,
  onScout,
  facilityState,
}) {
  const fil = language === "fil";
  const {
    facilities = [],
    status = "loading",
    retry,
    select,
    mapReady,
    savedAt,
  } = facilityState ?? {};
  const [expandedFacilities, setExpandedFacilities] = useState(null);
  const expanded = expandedFacilities === facilities;
  const categories = {
    Hospital: "Ospital",
    Clinic: "Klinika",
    "Health center": "Health center",
    "Police station": "Istasyon ng pulis",
    "Fire station": "Istasyon ng bumbero",
    School: "Paaralan",
    "Public school": "Pampublikong paaralan",
    "Local government office": "Tanggapan ng LGU",
  };
  return (
    <div className="detail-view hazard-support">
      <h2 ref={headingRef} tabIndex={-1}>
        {title}
      </h2>
      <p className="view-location">
        <Icon name="pin" size={17} />
        {location.label}
      </p>
      <HotlineDirectory location={location} language={language} />
      <section
        className="support-directory support-facilities"
        aria-labelledby="support-facilities-title"
      >
        <h3 id="support-facilities-title">
          {fil ? "Mga kritikal na pasilidad" : "Critical facilities"}
        </h3>
        <p className="facility-context">
          {fil
            ? `Sa loob ng ${facilityRadiusKm} km ng pin · OpenStreetMap. Maaaring kulang ang datos. Kumpirmahin ang serbisyo at paggamit sa LGU.`
            : `Within ${facilityRadiusKm} km of your pin · OpenStreetMap. Coverage may be incomplete. Confirm services and evacuation use with the LGU.`}
        </p>
        {savedAt && (
          <p className="facility-context">
            {fil ? "Naka-save na mga pasilidad mula " : "Saved facility records from "}
            <time dateTime={savedAt}>{new Date(savedAt).toLocaleString(language === "fil" ? "fil-PH" : "en-PH")}</time>
            {fil ? ". Maaaring nagbago na ang mga serbisyo." : ". Services may have changed."}
          </p>
        )}
        <div role="status">
          {status === "loading"
            ? fil
              ? "Kinukuha ang mga pasilidad…"
              : "Loading critical facilities…"
            : status === "error"
              ? fil
                ? "Hindi makuha ang mga pasilidad."
                : "Facilities unavailable."
              : status === "empty"
                ? fil
                  ? "Walang nakatalang pasilidad malapit sa pin."
                  : "No facilities returned near your pin."
                : null}
        </div>
        {status === "error" && (
          <button onClick={retry}>
            {fil ? "Subukang muli" : "Retry facilities"}
          </button>
        )}
        {status === "available" && !mapReady && (
          <p className="facility-context">
            {fil
              ? "Hindi pa handa ang mapa. Maaari mong tingnan ang mga tala ng pasilidad."
              : "The map is not ready. Facility source records are still available."}
          </p>
        )}
        <ul id="support-facilities-list">
          {(expanded ? facilities : facilities.slice(0, 5)).map((facility) => (
            <li key={facility.id}>
              <Icon
                name={facilityIcons[facility.badge] ?? "building"}
                size={22}
              />
              <div>
                <strong>{facility.name}</strong>
                <span>
                  {fil
                    ? (categories[facility.category] ?? facility.category)
                    : facility.category}{" "}
                  · {facility.distanceKm.toFixed(2)} km{" "}
                  {fil ? "tuwirang distansya" : "straight-line"}
                </span>
                <a
                  href={`https://www.openstreetmap.org/${facility.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {fil ? "Tingnan ang tala" : "View source record"}
                </a>
              </div>
              <button
                disabled={!mapReady}
                aria-label={`${fil ? "Ipakita sa mapa" : "Show on map"}: ${facility.name}`}
                onClick={() => select(facility.id)}
              >
                {fil ? "Ipakita sa mapa" : "Show on map"}
              </button>
            </li>
          ))}
        </ul>
        {facilities.length > 5 && (
          <button
            className="facility-list-toggle"
            aria-expanded={expanded}
            aria-controls="support-facilities-list"
            onClick={() => setExpandedFacilities(expanded ? null : facilities)}
          >
            {fil
              ? expanded
                ? "Ipakita ang mas kaunti"
                : "Ipakita ang lahat"
              : expanded
                ? "Show less"
                : "Show more"}
          </button>
        )}
      </section>
      <button className="hazard-support-scout" onClick={onScout}>
        <ScoutCharacter size={42} />
        <span>
          <strong>{fil ? "Magtanong kay Scout" : "Ask Scout"}</strong>
          <small>
            {fil
              ? "Pag-usapan ang hazard na ito."
              : "Talk through this hazard."}
          </small>
        </span>
        <Icon name="arrow" size={21} />
      </button>
    </div>
  );
}

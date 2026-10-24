import { useState } from "react";
import ResidentMap from "./demo/ResidentMap";
import { ResidentHeader } from "./ResidentAssessment";
import Icon from "./Icon";
import {
  demoLocation,
  getDemoCandidates,
  initialLayers,
} from "./demo/fixtures";
import "./resident.css";

export default function ResidentEntry({ language, onLanguage, onConfirm }) {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const [candidate, setCandidate] = useState(null);
  const [error, setError] = useState("");
  const candidates = getDemoCandidates(query);

  function adjust(point) {
    setCandidate((current) => ({
      ...current,
      ...point,
      label: "Adjusted demonstration pin",
    }));
  }
  function startAgain() {
    setCandidate(null);
    setQuery("");
    setSearched(false);
    setError("");
  }

  return (
    <div className="entry-app">
      <ResidentHeader language={language} onLanguage={onLanguage} />
      <main className={`entry-main ${candidate ? "confirm-main" : ""}`}>
        {!candidate ? (
          <section className="entry-content">
            <div className="entry-symbol">
              <Icon name="pin" size={35} />
            </div>
            <h1>
              {language === "fil"
                ? "Suriin ang isang lokasyon sa Pilipinas."
                : "Check a location in the Philippines."}
            </h1>
            <p>
              Understand available warnings, weather, and long-term
              susceptibility. Start by finding and confirming a place.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setSearched(true);
                setError("");
              }}
            >
              <label htmlFor="location-search">
                Address, barangay, city, or municipality
              </label>
              <div className="entry-search">
                <Icon name="search" size={22} />
                <input
                  id="location-search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setSearched(false);
                  }}
                  placeholder="Try Diliman or Quezon City"
                  required
                />
                <button className="primary-button" type="submit">
                  Search
                </button>
              </div>
            </form>
            <button
              className="geolocation-button"
              onClick={() =>
                setError(
                  "Browser geolocation requires the validated Philippine coverage and assessment service, which is not connected in this demonstration. Please choose a sample location below.",
                )
              }
            >
              <Icon name="target" size={19} />
              Use my location
            </button>
            {error && (
              <p className="entry-status" role="status">
                {error}
              </p>
            )}
            {searched && (
              <div className="search-results" aria-live="polite">
                {candidates.length ? (
                  candidates.map((place) => (
                    <button
                      key={place.label}
                      onClick={() => setCandidate(place)}
                    >
                      <Icon name="pin" size={22} />
                      <span>
                        <strong>{place.label}</strong>
                        <small>Philippines · Sample location</small>
                      </span>
                      <Icon name="chevron" className="point-right" size={19} />
                    </button>
                  ))
                ) : (
                  <p>
                    No demonstration locations match. Try Diliman or Quezon
                    City. Nationwide search is not connected yet.
                  </p>
                )}
              </div>
            )}
            <div className="entry-demo-notice">
              <strong>Resident assessment preview</strong>
              <p>
                This build uses demonstration data. Location search is limited
                to sample places; it does not provide operational hazard
                assessments.
              </p>
              <button
                className="text-button"
                onClick={() => setCandidate(demoLocation)}
              >
                Preview Diliman assessment
                <Icon name="arrow" size={18} />
              </button>
            </div>
            <p className="privacy-note">
              No account or remembered location. Basemap tiles are fetched from
              OpenFreeMap when you open the map.
            </p>
          </section>
        ) : (
          <>
            <ResidentMap
              location={candidate}
              layers={initialLayers}
              onLayerChange={() => {}}
              confirmation
              onAdjust={adjust}
            />
            <section className="confirmation-content">
              <h1>Confirm your location</h1>
              <p>Check the pin before viewing your assessment.</p>
              <strong className="confirmed-label">
                <Icon name="pin" size={23} />
                {candidate.label}
              </strong>
              <p className="confirm-help">
                Click the map, drag the pin, or edit the coordinates below.
                These sample coordinates are for previewing the interface.
              </p>
              <div className="coordinate-fields">
                <label>
                  Latitude
                  <input
                    type="number"
                    step="0.0001"
                    value={candidate.lat}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value)) adjust({ lat: value });
                    }}
                  />
                </label>
                <label>
                  Longitude
                  <input
                    type="number"
                    step="0.0001"
                    value={candidate.lon}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value)) adjust({ lon: value });
                    }}
                  />
                </label>
              </div>
              <button
                className="primary-button confirm-button"
                onClick={() => {
                  if (
                    candidate.lat < 14.6 ||
                    candidate.lat > 14.72 ||
                    candidate.lon < 120.98 ||
                    candidate.lon > 121.12
                  )
                    setError(
                      "This demonstration only supports sample pins near Quezon City. This is a preview limit, not the Philippine geographic eligibility policy.",
                    );
                  else onConfirm(candidate);
                }}
              >
                Check this location
                <Icon name="arrow" size={20} />
              </button>
              {error && (
                <p className="entry-status" role="alert">
                  {error}
                </p>
              )}
              <button className="back-button" onClick={startAgain}>
                <Icon name="back" size={18} />
                Search again
              </button>
              <p className="privacy-note">
                Sample information only. No assessment-provider request is made.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

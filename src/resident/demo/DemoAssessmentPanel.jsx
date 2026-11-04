import { useEffect, useRef, useState } from "react";
import Icon from "../Icon";
import ScoutCharacter from "../ScoutCharacter";
import HazardSupport from "../HazardSupport";
import {
  conditions,
  hazards,
  copy,
  sampleTime,
  getScoutReply,
} from "./fixtures";

export default function DemoAssessmentPanel({
  facilityState,
  language,
  location,
}) {
  const [view, setView] = useState("assessment");
  const [detail, setDetail] = useState(null);
  const [phase, setPhase] = useState("Prepare now");
  const [hazard, setHazard] = useState("Flood");
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const timerRef = useRef(null);
  const panelRef = useRef(null);
  const text = copy[language];
  const titleRef = useRef(null);
  const lastView = useRef(view);
  useEffect(() => {
    if (lastView.current !== view) {
      titleRef.current?.focus();
      panelRef.current?.scrollTo({ top: 0 });
      lastView.current = view;
    }
  }, [view]);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  function showDetail(item) {
    setDetail(item);
    setView("detail");
  }
  function send(message) {
    const input = message.trim();
    if (!input || sending) return;
    setQuestion("");
    setMessages((items) => [...items, { role: "user", text: input }]);
    setSending(true);
    timerRef.current = setTimeout(() => {
      setMessages((items) => [
        ...items,
        { role: "scout", text: getScoutReply(input) },
      ]);
      setSending(false);
    }, 350);
  }
  function sourceLink(item) {
    const label = hazards.some((hazard) => hazard.id === item.id)
      ? "Details"
      : "Source & details";
    return (
      <button
        className="source-link"
        aria-label={`${label}: ${item.title === "Sample warning · Demo only" ? "Official warnings" : item.title}`}
        onClick={() => showDetail(item)}
      >
        {label} <Icon name="arrow" size={17} />
      </button>
    );
  }

  return (
    <aside
      className="assessment-panel"
      ref={panelRef}
      tabIndex={0}
      aria-label="Resident assessment"
    >
      <div className="demo-banner">
        <span className="banner-icon">!</span>
        <div>
          <strong>{text.banner}</strong>
          <p>{text.bannerText}</p>
        </div>
      </div>
      {view !== "assessment" && (
        <div className="support-navigation">
          <button className="back-button" onClick={() => setView("assessment")}>
            <Icon name="back" size={20} />
            {text.back}
          </button>
          {view === "scout" && (
            <button
              className="source-link"
              onClick={() => setView("assessment")}
            >
              View official warnings
            </button>
          )}
        </div>
      )}
      {view === "assessment" && (
        <>
          {conditions.map((item) => (
            <section className={`assessment-section ${item.id}`} key={item.id}>
              <h2
                ref={item.id === "warnings" ? titleRef : undefined}
                tabIndex={item.id === "warnings" ? -1 : undefined}
              >
                {text[item.id]}
              </h2>
              <div
                className={`condition-row ${item.id === "warnings" ? "warning-card" : ""}`}
              >
                <Icon name={item.icon} size={36} className="condition-icon" />
                <div className="condition-description">
                  <h3>{item.title}</h3>
                  <p>
                    {language === "fil" ? (
                      <>
                        <span className="translation-note">
                          Halimbawang datos; hindi live.
                        </span>
                        <br />
                        {item.description}
                      </>
                    ) : (
                      item.description
                    )}
                  </p>
                </div>
                <div className="condition-provenance">
                  <span
                    className={`sample-tag ${item.id === "warnings" ? "warning-tag" : ""}`}
                  >
                    SAMPLE
                  </span>
                  <p>
                    {item.id === "forecast" ? (
                      <>
                        For Oct 26–29, 2024
                        <br />
                        (next 24–72 hours)
                      </>
                    ) : (
                      <>
                        As of Oct 26, 2024
                        <br />
                        10:00 AM (PHT)
                      </>
                    )}
                  </p>
                  {sourceLink(item)}
                </div>
              </div>
            </section>
          ))}
          <section className="assessment-section susceptibility">
            <h2>{text.susceptibility}</h2>
            {hazards.map((item) => (
              <div className="hazard-row" key={item.id}>
                <Icon name={item.icon} size={34} className="condition-icon" />
                <div className="condition-description">
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
                <div className="hazard-result">
                  <span
                    className={`classification-tag ${item.state === "unavailable" ? "unavailable-tag" : ""}`}
                  >
                    {item.state === "available"
                      ? `${item.classification} ${language === "fil" ? "na antas ng hazard" : "hazard level"}`
                      : item.classification}
                  </span>
                  {sourceLink(item)}
                </div>
              </div>
            ))}
          </section>
          <div className="susceptibility-note">
            <Icon name="info" size={22} />
            <p>{text.note}</p>
          </div>
          <div className="support-actions">
            <button
              className="prepare-action"
              onClick={() => setView("prepare")}
            >
              <Icon name="clipboard" size={35} />
              <span>
                <strong>{text.prepare}</strong>
                <small>Preparation resources (demo).</small>
              </span>
              <Icon name="chevron" className="point-right" size={21} />
            </button>
            <button className="scout-action" onClick={() => setView("scout")}>
              <ScoutCharacter />
              <span>
                <strong>{text.scout}</strong>
                <small>Sample assessment answers.</small>
              </span>
              <Icon name="arrow" size={20} />
            </button>
          </div>
        </>
      )}
      {view === "detail" &&
        detail &&
        (hazards.some((item) => item.id === detail.id) ? (
          <HazardSupport
            facilityState={facilityState}
            title={detail.title}
            location={location}
            language={language}
            headingRef={titleRef}
            onScout={() => setView("scout")}
          />
        ) : (
          <div className="detail-view">
            <h2 ref={titleRef} tabIndex={-1}>
              {detail.id === "warnings" ? text.warnings : detail.title}
            </h2>
            <span
              className={
                detail.state === "unavailable"
                  ? "classification-tag unavailable-tag"
                  : "classification-tag"
              }
            >
              {detail.classification || "Sample information"}
              {detail.state !== "unavailable" ? " (sample)" : ""}
            </span>
            <p className="detail-intro">
              {detail.state === "unavailable"
                ? "No storm-surge dataset is connected for this demonstration. An unavailable result does not mean low susceptibility or safety."
                : "This result illustrates the assessment interface. It is not derived from an agency dataset and cannot describe actual conditions or susceptibility at this location."}
            </p>
            <div className="susceptibility-note">
              <Icon name="info" size={22} />
              <p>
                {detail.type === "Modeled susceptibility"
                  ? text.note
                  : "Sample information is not an active warning or live observation."}
              </p>
            </div>
            <dl className="source-metadata">
              <div>
                <dt>Information type</dt>
                <dd>{detail.type}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{location.label}</dd>
              </div>
              <div>
                <dt>Source agency</dt>
                <dd>No provider connected · demonstration</dd>
              </div>
              <div>
                <dt>Illustrative data time</dt>
                <dd>
                  {detail.state === "unavailable"
                    ? "Not supplied by source"
                    : sampleTime}
                </dd>
              </div>
            </dl>
            <details className="provenance-details" open>
              <summary>Dataset & source provenance</summary>
              <dl className="source-metadata">
                {[
                  "Original agency classification",
                  "Dataset / version",
                  "Dataset date",
                  "Retrieval / import time",
                  "Geographic coverage",
                  "Spatial resolution",
                  "Scenario / return period",
                  "Source link",
                ].map((field) => (
                  <div key={field}>
                    <dt>{field}</dt>
                    <dd>Not supplied by source</dd>
                  </div>
                ))}
              </dl>
            </details>
            <p className="detail-footnote">
              The illustrative map cells and boundary are schematic, not
              official hazard geometry. The basemap uses OpenStreetMap data via
              OpenFreeMap. Buildings appear only where geometry and height data
              are supplied.
            </p>
          </div>
        ))}
      {view === "prepare" && (
        <div className="prepare-view">
          <h2 ref={titleRef} tabIndex={-1}>
            {text.prepare}
          </h2>
          <p className="view-location">
            <Icon name="pin" size={17} />
            {location.label}
          </p>
          <label className="field-label" htmlFor="prepare-hazard">
            Hazard
          </label>
          <select
            id="prepare-hazard"
            value={hazard}
            onChange={(event) => setHazard(event.target.value)}
          >
            {hazards.map((item) => (
              <option key={item.id}>{item.title}</option>
            ))}
          </select>
          <div
            className="phase-tabs"
            role="tablist"
            aria-label="Preparation phase"
          >
            {[
              "Prepare now",
              "When conditions worsen",
              "During the event",
              "After the event",
            ].map((item) => (
              <button
                key={item}
                id={`phase-${item.replaceAll(" ", "-")}`}
                role="tab"
                aria-selected={phase === item}
                aria-controls="guidance-panel"
                onClick={() => setPhase(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <section
            className="guidance-empty"
            id="guidance-panel"
            role="tabpanel"
            aria-labelledby={`phase-${phase.replaceAll(" ", "-")}`}
          >
            <Icon name="clipboard" size={40} />
            <h3>Reviewed guidance is not yet available</h3>
            <p>
              {hazard} · {phase} · {language === "fil" ? "Filipino" : "English"}
            </p>
            <p>
              No reviewed content or review date has been supplied. Safety
              instructions will appear here only after human review; an English
              item will not silently substitute for a missing Filipino
              translation.
            </p>
          </section>
          <h3 className="resource-heading">Official learning resources</h3>
          <p className="resource-intro">
            These links are reference resources, not a reviewed ADYA guidance
            library.
          </p>
          <a
            className="resource-link"
            href="https://www.pagasa.dost.gov.ph/learning-tools/floods"
            target="_blank"
            rel="noreferrer"
          >
            PAGASA · Flood information
            <Icon name="arrow" size={18} />
          </a>
          <a
            className="resource-link"
            href="https://www.pagasa.dost.gov.ph/information/storm-surge"
            target="_blank"
            rel="noreferrer"
          >
            PAGASA · Storm-surge information
            <Icon name="arrow" size={18} />
          </a>
        </div>
      )}
      {view === "scout" && (
        <div className="scout-view">
          <div className="scout-view-title">
            <ScoutCharacter size={64} />
            <div>
              <h2 ref={titleRef} tabIndex={-1}>
                {text.scout}
              </h2>
              <p>Assessment explainer · Demo</p>
            </div>
          </div>
          <p className="view-location">
            <Icon name="pin" size={17} />
            {location.label}
          </p>
          <div className="scout-disclosure">
            Scout uses only this sample assessment. Live AI and agency guidance
            are not connected.
          </div>
          <div className="conversation" role="log" aria-live="polite">
            <div className="scout-message">
              <strong>Scout</strong>
              <p>
                I can help you understand what this assessment shows, what is
                missing, and where to find preparation resources.
              </p>
            </div>
            {messages.map((message, index) => (
              <div className={`${message.role}-message`} key={index}>
                <strong>{message.role === "user" ? "You" : "Scout"}</strong>
                <p>{message.text}</p>
                {message.role === "scout" &&
                  /flood classification/.test(message.text) && (
                    <button
                      className="source-link"
                      onClick={() => showDetail(hazards[0])}
                    >
                      Flood source & details
                      <Icon name="arrow" size={17} />
                    </button>
                  )}
              </div>
            ))}
            {sending && (
              <div className="scout-message" role="status">
                Scout is replying…
              </div>
            )}
          </div>
          <div className="suggested-prompts">
            {[
              "Explain my flood result",
              "What information is unavailable?",
              "Show preparation steps",
            ].map((prompt) => (
              <button
                disabled={sending}
                onClick={() => send(prompt)}
                key={prompt}
              >
                {prompt}
              </button>
            ))}
          </div>
          <form
            className="scout-input"
            onSubmit={(event) => {
              event.preventDefault();
              send(question);
            }}
          >
            <label className="sr-only" htmlFor="scout-question">
              Ask Scout a question
            </label>
            <input
              id="scout-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask about this assessment…"
              maxLength={1000}
            />
            <button
              type="submit"
              disabled={!question.trim() || sending}
              aria-label="Send question"
            >
              <Icon name="send" size={22} />
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}

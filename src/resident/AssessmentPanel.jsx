import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import ScoutCharacter from "./ScoutCharacter";
import HazardSupport from "./HazardSupport";
import { copy } from "./assessment";
import {
  disconnectedConditions,
  icons,
  presentHazard,
  titles,
} from "./presentation";
import { getScoutReply } from "./scout";
import { palettes } from "./mapProducts";

function ScoutConversation({ session, language, showDetail, hidden }) {
  const [messages, setMessages] = useState([]),
    [question, setQuestion] = useState(""),
    [sending, setSending] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  function send(input) {
    const message = input.trim();
    if (!message || sending) return;
    setQuestion("");
    setSending(true);
    setMessages((items) => [...items, { role: "user", text: message }]);
    const reply = getScoutReply(message, { session, language });
    timer.current = setTimeout(() => {
      setMessages((items) => [...items, { role: "scout", ...reply }]);
      setSending(false);
    }, 350);
  }
  return (
    <div className="scout-conversation" hidden={hidden}>
      <div className="scout-disclosure">
        Scout explains the validated assessment. Warnings and other disconnected
        providers remain unavailable.
      </div>
      <div className="conversation" role="log" aria-live="polite">
        <div className="scout-message">
          <strong>Scout</strong>
          <p>
            I can explain the displayed results, their sources, and missing
            information.
          </p>
        </div>
        {messages.map((message, index) => (
          <div key={index} className={`${message.role}-message`}>
            <strong>{message.role === "user" ? "You" : "Scout"}</strong>
            <p>{message.text}</p>
            {message.links?.map((link) => (
              <button
                className="source-link"
                key={link.hazardId}
                onClick={() => showDetail(link.hazardId)}
              >
                {link.label}
                <Icon name="arrow" size={17} />
              </button>
            ))}
          </div>
        ))}
        {sending && (
          <div role="status" className="scout-message">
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
          <button key={prompt} disabled={sending} onClick={() => send(prompt)}>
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
          aria-label="Send question"
          disabled={sending || !question.trim()}
        >
          <Icon name="send" size={22} />
        </button>
      </form>
    </div>
  );
}
export default function AssessmentPanel({
  facilityState,
  location,
  language,
  session,
  onRetry,
  onRefresh,
}) {
  const [view, setView] = useState("assessment"),
    [detailId, setDetailId] = useState(null),
    [phase, setPhase] = useState("Prepare now"),
    [hazard, setHazard] = useState("Flood");
  const panel = useRef(null),
    title = useRef(null),
    lastView = useRef(view),
    text = copy[language];
  useEffect(() => {
    if (lastView.current !== view) {
      title.current?.focus();
      panel.current?.scrollTo({ top: 0 });
      lastView.current = view;
    }
  }, [view]);
  const rows = ["flood", "landslide", "surge"].map(
    (hazardId) =>
      session.assessment?.hazards.find(
        (item) => item.hazardId === hazardId,
      ) ?? {
        hazardId,
        state: session.phase.startsWith("loading") ? "loading" : "unavailable",
        classification: null,
        reason: null,
      },
  );
  const condition = disconnectedConditions.find((item) => item.id === detailId);
  function showDetail(id) {
    setDetailId(id);
    setView("detail");
  }
  function sourceButton(id, label) {
    return (
      <button
        className="source-link"
        aria-label={`Source & details: ${label}`}
        onClick={() => showDetail(id)}
      >
        Source & details
        <Icon name="arrow" size={17} />
      </button>
    );
  }
  return (
    <aside
      className="assessment-panel"
      ref={panel}
      tabIndex={0}
      aria-label="Resident assessment"
      data-release-id={session.release?.releaseId ?? ""}
    >
      <div className="pilot-notice">
        <strong>
          {session.release?.hazards.some((h) =>
            h.sourceRecords.some((r) => r.usage === "demo"),
          )
            ? "Private Batangas demo"
            : "Batangas hazard pilot"}
        </strong>
        <p>
          {session.release?.hazards.some((h) =>
            h.sourceRecords.some((r) => r.usage === "demo"),
          )
            ? "Flood, landslide and storm surge source maps. Evaluated coverage is unverified; missing polygons do not establish safety."
            : "Flood, landslide and storm surge. Coverage may be partial; other hazards are outside this pilot."}
        </p>
        {session.release && <small>Release: {session.release.releaseId}</small>}
      </div>
      {session.error && (
        <div role="status" className="assessment-status">
          <p>
            {session.error.code === "release_unavailable"
              ? "No published hazard release is available."
              : "The hazard assessment could not be refreshed."}{" "}
            {session.assessment
              ? "The previous validated result and matching map release are retained."
              : "No classification has been substituted."}
          </p>
          {session.error.retryable && (
            <button className="source-link" onClick={onRetry}>
              Retry assessment
            </button>
          )}
        </div>
      )}
      {session.release && (
        <button
          className="source-link refresh-assessment"
          onClick={onRefresh}
          disabled={session.phase.startsWith("loading")}
        >
          Refresh release and assessment
        </button>
      )}
      {session.release?.updateWarning && (
        <p role="status" className="assessment-status">
          Update warning: {session.release.updateWarning.message} ·{" "}
          {session.release.updateWarning.recordedAt}
        </p>
      )}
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
          {disconnectedConditions.map((item) => (
            <section className={`assessment-section ${item.id}`} key={item.id}>
              <h2
                ref={item.id === "warnings" ? title : undefined}
                tabIndex={item.id === "warnings" ? -1 : undefined}
              >
                {text[item.id]}
              </h2>
              <div
                className={`condition-row ${item.id === "warnings" ? "warning-card" : ""}`}
              >
                <Icon name={item.icon} size={36} className="condition-icon" />
                <div className="condition-description">
                  <h3>Unavailable</h3>
                  <p>{item.integration} is not connected.</p>
                </div>
                <div className="condition-provenance">
                  {sourceButton(item.id, text[item.id])}
                </div>
              </div>
            </section>
          ))}
          <section
            className="assessment-section hazard-levels"
            aria-labelledby="hazard-levels-title"
          >
            <h2 id="hazard-levels-title">
              {language === "fil"
                ? "Mga antas ng hazard sa inyong lugar"
                : "Hazard levels in your area"}
            </h2>
            <p className="hazard-levels-context">
              {language === "fil"
                ? "Para sa napiling lokasyon sa mapa."
                : "For your selected location on the map."}
            </p>
            <div className="hazard-levels-list">
              {rows.map((row) => {
                const result = presentHazard(
                  row,
                  language,
                  session.release?.hazards.find(
                    (item) => item.hazardId === row.hazardId,
                  ),
                );
                const name = {
                  flood: "Flood",
                  landslide: "Landslide",
                  surge: "Storm surge",
                }[row.hazardId];
                return (
                  <div
                    key={row.hazardId}
                    className="hazard-row hazard-level-row"
                    data-hazard-id={row.hazardId}
                    data-state={row.state}
                  >
                    <span className="hazard-level-icon">
                      <Icon name={icons[row.hazardId]} size={28} />
                    </span>
                    <div className="hazard-level-content">
                      <h3>{name}</h3>
                      <span
                        className={`classification-tag hazard-level-value${row.state !== "available" ? " unavailable-tag" : ""}`}
                        data-indicator={result.indicator}
                        aria-live="polite"
                      >
                        <span
                          className="hazard-level-marker"
                          aria-hidden="true"
                          style={
                            result.paletteKey
                              ? {
                                  backgroundColor:
                                    palettes[row.hazardId][
                                      Number(result.paletteKey) - 1
                                    ],
                                }
                              : undefined
                          }
                        />
                        {result.label}
                      </span>
                      {(row.reason ||
                        row.classificationBasis === "demo_source_map") && (
                        <p className="hazard-level-note">
                          {result.description}
                        </p>
                      )}
                    </div>
                    <button
                      className="hazard-info-button"
                      aria-label={`Details: ${result.title}`}
                      title={
                        language === "fil"
                          ? `Mga detalye: ${name}`
                          : `Details: ${name}`
                      }
                      onClick={() => showDetail(row.hazardId)}
                    >
                      <Icon name="info" size={21} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
          <div className="susceptibility-note">
            <Icon name="info" size={22} />
            <p>
              {language === "fil"
                ? "Mga antas mula sa hazard maps, hindi mga kasalukuyang babala. Para lamang sa napiling lokasyon. Ang kulang na datos ay hindi nangangahulugang ligtas."
                : "Mapped hazard levels, not live warnings. Results apply to your selected point. Missing data does not establish safety."}
            </p>
          </div>
          <div className="support-actions">
            <button
              className="prepare-action"
              onClick={() => setView("prepare")}
            >
              <Icon name="clipboard" size={35} />
              <span>
                <strong>{text.prepare}</strong>
                <small>Reviewed guidance unavailable.</small>
              </span>
              <Icon name="chevron" size={21} />
            </button>
            <button className="scout-action" onClick={() => setView("scout")}>
              <ScoutCharacter />
              <span>
                <strong>{text.scout}</strong>
                <small>Explain this assessment.</small>
              </span>
              <Icon name="arrow" size={20} />
            </button>
          </div>
        </>
      )}
      {view === "detail" &&
        (titles[detailId] ? (
          <HazardSupport
            facilityState={facilityState}
            title={titles[detailId]}
            location={location}
            language={language}
            headingRef={title}
            onScout={() => setView("scout")}
          />
        ) : (
          <div className="detail-view">
            <h2 ref={title} tabIndex={-1}>
              {text[condition?.id] ?? "Source details"}
            </h2>
            <span className="classification-tag unavailable-tag">
              Unavailable
            </span>
            <p>
              {condition?.integration} is not connected. No provider readings or
              timestamps are available.
            </p>
            {condition?.id === "warnings" && (
              <p>Unavailable warning information does not establish safety.</p>
            )}
          </div>
        ))}
      {view === "prepare" && (
        <div className="prepare-view">
          <h2 ref={title} tabIndex={-1}>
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
            {Object.values(titles).map((label) => (
              <option key={label}>{label}</option>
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
              No source-reviewed content or review date has been supplied.
              Missing translations are not replaced with unreviewed
              instructions.
            </p>
          </section>
        </div>
      )}
      {view === "scout" && (
        <div className="scout-view-title">
          <ScoutCharacter size={64} />
          <div>
            <h2 ref={title} tabIndex={-1}>
              {text.scout}
            </h2>
            <p>Assessment explainer</p>
          </div>
        </div>
      )}
      <ScoutConversation
        key={`${session.release?.releaseId ?? "none"}:${session.assessment?.assessedAt ?? "none"}`}
        session={session}
        language={language}
        showDetail={showDetail}
        hidden={view !== "scout"}
      />
    </aside>
  );
}

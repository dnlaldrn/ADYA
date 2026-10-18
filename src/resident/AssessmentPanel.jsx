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
  const bubbles = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    bubbles.current?.scrollTo({
      top: bubbles.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, sending]);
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
    <div
      className={`scout-conversation min-h-0 flex-1 flex-col ${hidden ? "hidden" : "flex"}`}
    >
      {/* Stage: bubbles at the top-right, duck at the bottom-left */}
      <div className="flex min-h-0 flex-1 flex-col justify-between py-3">
        <div
          ref={bubbles}
          aria-live="polite"
          className="flex max-h-[60%] w-[min(80%,420px)] flex-col gap-2 self-end overflow-y-auto"
        >
          {messages.map((m, i) => (
            <div
              key={i}
              className={
                m.role === "user"
                  ? "self-end rounded-2xl rounded-br-sm bg-blue-600 px-3.5 py-2.5 leading-snug text-white"
                  : "self-start rounded-2xl rounded-bl-sm bg-slate-100 px-3.5 py-2.5 leading-snug text-slate-900"
              }
            >
              {m.text}
            </div>
          ))}
          {sending && (
            <div className="self-start rounded-2xl rounded-bl-sm bg-slate-100 px-3.5 py-2.5 text-slate-500">
              …
            </div>
          )}
        </div>
        <div className="pointer-events-none self-start">
          <ScoutCharacter size={220} />
        </div>
      </div>

      <form
        className="scout-input flex items-center gap-2 pt-2"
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
          className="min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-4 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about this assessment…"
          maxLength={1000}
        />
        <button
          type="submit"
          aria-label="Send question"
          disabled={sending || !question.trim()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/50 disabled:cursor-not-allowed disabled:bg-slate-300"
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
      className="assessment-panel flex flex-col"
      ref={panel}
      tabIndex={0}
      aria-label="Resident assessment"
      data-release-id={session.release?.releaseId ?? ""}
    >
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
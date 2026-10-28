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
import { palettes } from "./mapProducts";
import { pickScenario } from "../../shared/hazard-contract.mjs";
import { offlineStore } from "../offline/offlineStore";
import { offlineForecastReply } from "./offlineScout";

// Reads coordinates from the `location` prop. Accepts { latitude, longitude }
// or { lat, lng } / { lat, lon }. Returns null if no usable point is selected.
function readLocation(location) {
  const lat = Number(location?.latitude ?? location?.lat ?? NaN);
  const lng = Number(
    location?.longitude ?? location?.lng ?? location?.lon ?? NaN,
  );
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    latitude: lat,
    longitude: lng,
    name: location.name ?? location.label ?? null,
  };
}

function ScoutConversation({
  language,
  location,
  hidden,
  batangas,
  onLive,
}) {
  const fil = language === "fil";
  // Only the latest AI reply is shown, in one speech bubble.
  // null = nothing asked yet, so the greeting is shown.
  const [reply, setReply] = useState(null),
    [question, setQuestion] = useState(""),
    [sending, setSending] = useState(false),
    [offline, setOffline] = useState(false),
    // The forecast day the chat duck dresses for; plain until Scout answers about a day.
    [askedWeather, setAskedWeather] = useState(null);
  const bubble = useRef(null);
  const controller = useRef(null);

  // Cancel any in-flight request when this component unmounts
  // (it remounts whenever the release/assessment changes, via its key).
  useEffect(() => () => controller.current?.abort(), []);

  // Start reading each new reply from the top of the bubble
  useEffect(() => {
    bubble.current?.scrollTo({ top: 0 });
  }, [reply]);

  const greeting = fil
    ? "Kumusta! Ako si Scout. Magtanong tungkol sa assessment na ito."
    : "Hi! I'm Scout. Ask me about this assessment.";
  const thinking = fil ? "Nag-iisip si Scout…" : "Scout is thinking…";
  const failure = fil
    ? "Hindi maabot ang AI service. Subukan muli mamaya."
    : "Unable to reach the AI service. Please try again later.";
  const empty = fil
    ? "Pasensya na, hindi ako nakabuo ng sagot."
    : "Sorry, I couldn't generate a response.";
  const openSaved = fil
    ? "Buksan ang naka-save na panahon at babala"
    : "Open saved weather and warnings";

  // No model offline: answer from the saved forecast, and keep the link to the saved pages.
  async function answerOffline(message) {
    const answer = offlineForecastReply(
      message,
      await offlineStore.get().catch(() => null),
      Date.now(),
      language,
    );
    setReply(answer.text);
    setOffline(true);
    if (answer.weather) setAskedWeather(answer.weather);
  }

  async function send(input) {
    const message = input.trim();
    if (!message || sending) return;
    // The user's message is sent but not displayed
    setQuestion("");
    if (!navigator.onLine) return answerOffline(message);
    setOffline(false);
    setSending(true);

    // Coordinates travel as fields only; the server rounds them (~1 km) before any use.
    const place = readLocation(location);

    controller.current = new AbortController();
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          ...(place && {
            latitude: place.latitude,
            longitude: place.longitude,
          }),
          ...(typeof batangas === "boolean" && { batangas }),
          language,
        }),
        signal: controller.current.signal,
      });
      if (!response.ok) throw new Error(`Server error: ${response.status}`);
      const data = await response.json();
      setReply(data.response || empty);
      if (data.weather) setAskedWeather(data.weather);
    } catch (error) {
      if (error.name === "AbortError") return; // unmounted, nothing to update
      // fetch rejects with a TypeError when the server cannot be reached at all.
      if (error.name === "TypeError") return await answerOffline(message);
      console.error("Chat error:", error);
      setReply(failure);
    } finally {
      if (!controller.current?.signal.aborted) setSending(false);
    }
  }

  return (
    <div
      className={`scout-conversation min-h-0 flex-1 flex-col ${hidden ? "hidden" : "flex"}`}
    >
      {/* Stage: speech bubble on top, duck below it */}
      <div className="flex min-h-0 flex-1 flex-col justify-end gap-3 py-3">
        <div className="relative ml-auto w-[90%]">
          <div
            ref={bubble}
            role="log"
            aria-live="polite"
            aria-label="Scout's reply"
            className={`max-h-[40vh] overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#eff4f8] p-4 text-sm leading-[1.65] text-[#263f5e] ${
              sending ? "animate-pulse" : ""
            }`}
          >
            {offline && !sending ? (
              <>
                {reply}
                {onLive && (
                  <button
                    type="button"
                    className="scout-saved-link"
                    onClick={onLive}
                  >
                    {openSaved}
                  </button>
                )}
              </>
            ) : sending ? (
              thinking
            ) : (
              (reply ?? greeting)
            )}
          </div>
          {/* Tail: a rotated square on the bottom edge, pointing down at the duck */}
          <div
            aria-hidden="true"
            className="absolute -bottom-2 left-16 h-4 w-4 rotate-45 bg-[#eff4f8]"
          />
        </div>

        <div className="pointer-events-none self-start">
          <ScoutCharacter size={220} weather={askedWeather?.group} />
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
          placeholder="Ask Scout"
          maxLength={1000}
          disabled={sending}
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
  batangas = null,
  onLive,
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
  const entries = Object.fromEntries(
    (session.assessment?.hazards ?? []).map((entry) => [entry.hazardId, entry]),
  );
  const rows = ["flood", "landslide", "surge"].map((hazardId) =>
    entries[hazardId]
      ? pickScenario(entries[hazardId])
      : {
          hazardId,
          state: session.phase.startsWith("loading")
            ? "loading"
            : "unavailable",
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
                const pkgEntry = session.release?.hazards.find(
                  (item) => item.hazardId === row.hazardId,
                );
                const result = presentHazard(
                  row,
                  language,
                  pkgEntry && row.scenario
                    ? pickScenario(pkgEntry, row.scenario.id)
                    : undefined,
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
                        row.classificationBasis === "demo_source_map" ||
                        result.indicator === "none") && (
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
        language={language}
        location={location}
        hidden={view !== "scout"}
        batangas={batangas}
        onLive={onLive}
      />
    </aside>
  );
}

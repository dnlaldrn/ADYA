import { Fragment, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import HazardLegend from "./HazardLegend";
import ScoutCharacter from "./ScoutCharacter";
import HazardSupport from "./HazardSupport";
import { copy } from "./assessment";
import {
  disconnectedConditions,
  icons,
  presentHazard,
} from "./presentation";
import { palettes } from "./mapProducts";
import { pickScenario } from "../../shared/hazard-contract.mjs";
import { offlineStore } from "../offline/offlineStore";
import { offlineForecastReply } from "./offlineScout";
import { hazardReply } from "./scout";
import { hotlineReply } from "./hotlines";
import { facilityReply } from "./facilityScout";
import directory from "../../data/hotlines/batangas.json";
import WarningsPanel from "../live/WarningsPanel";
import ForecastPanel from "../live/ForecastPanel";
import TodayPanel from "../live/TodayPanel";
import { useLiveFeed } from "../live/useLiveFeed";
import { conditionLabel, value } from "../live/weatherFormat";
import { remainingForecastDays, todayWeather } from "../offline/bundle";
import RainfallPanel from "../live/RainfallPanel";
import PreparePanel from "./PreparePanel";
import { prepareCopy } from "./prepare";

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
  facilityState,
  language,
  location,
  hidden,
  batangas,
  municipalityId,
  onLive,
  session,
}) {
  const fil = language === "fil";
  // Only the latest AI reply is shown, in one speech bubble.
  // null = nothing asked yet, so the greeting is shown.
  const [reply, setReply] = useState(null),
    [question, setQuestion] = useState(""),
    [sending, setSending] = useState(false),
    [offline, setOffline] = useState(false),
    // { hotlines, note } when the latest reply is a hotline answer.
    [hotlines, setHotlines] = useState(null),
    [facilityAnswer, setFacilityAnswer] = useState(null),
    // The forecast day the chat duck dresses for; plain until Scout answers about a day.
    [askedWeather, setAskedWeather] = useState(null);
  const bubble = useRef(null);
  const controller = useRef(null);
  const activeRequest = useRef(0);

  // Cancel any in-flight request when this component unmounts
  // (it remounts whenever the release/assessment changes, via its key).
  useEffect(() => () => {
    activeRequest.current++;
    controller.current?.abort();
  }, []);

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
  async function answerOffline(message, requestId) {
    const answer = offlineForecastReply(
      message,
      await offlineStore.get().catch(() => null),
      Date.now(),
      language,
    );
    if (requestId !== activeRequest.current) return;
    setReply(answer.text);
    setOffline(true);
    if (answer.weather) setAskedWeather(answer.weather);
  }

  async function send(input) {
    const message = input.trim();
    if (!message || sending) return;
    const requestId = ++activeRequest.current;
    setAskedWeather(null);
    setFacilityAnswer(null);
    // The user's message is sent but not displayed
    setQuestion("");
    // Hotlines come from the directory bundled with the app, online or offline, never from the model.
    const hotline = hotlineReply(
      message,
      directory,
      { philippines: true, batangas, municipalityId },
      language,
    );
    setHotlines(hotline);
    if (hotline) {
      setOffline(false);
      return setReply(hotline.text);
    }
    const nearby = facilityReply(message, facilityState, language);
    if (nearby) {
      setOffline(false);
      setFacilityAnswer(nearby);
      return setReply(nearby.text);
    }
    // Hazard levels come from the assessment on screen, by code: same answer online and offline, no request sent.
    const hazard = hazardReply(message, {
      session,
      language,
      online: navigator.onLine,
    });
    if (hazard) {
      setOffline(false);
      return setReply(hazard.text);
    }
    if (!navigator.onLine) return answerOffline(message, requestId);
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
      if (requestId !== activeRequest.current) return;
      setReply(data.response || empty);
      if (data.weather) setAskedWeather(data.weather);
    } catch (error) {
      if (requestId !== activeRequest.current || error.name === "AbortError") return;
      // fetch rejects with a TypeError when the server cannot be reached at all.
      if (error.name === "TypeError") return await answerOffline(message, requestId);
      console.error("Chat error:", error);
      setReply(failure);
    } finally {
      if (requestId === activeRequest.current && !controller.current?.signal.aborted) setSending(false);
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
              <>
                {reply ?? greeting}
                {facilityAnswer?.facilities.length > 0 && (
                  <ul className="scout-hotlines">
                    {facilityAnswer.facilities.map((facility) => (
                      <li key={facility.id}>
                        <a href={`https://www.openstreetmap.org/${facility.id}`} target="_blank" rel="noopener noreferrer">
                          {fil ? "Tingnan ang tala" : "View source record"}: {facility.name}
                        </a>
                        {facilityState.mapReady && (
                          <button type="button" className="scout-saved-link" onClick={() => facilityState.select(facility.id)}>
                            {fil ? "Ipakita sa mapa" : "Show on map"}: {facility.name}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {hotlines && (
                  <>
                    <ul className="scout-hotlines">
                      {hotlines.hotlines.map((hotline) => (
                        <li key={hotline.id}>
                          <strong>{hotline.name}</strong>
                          {hotline.phones.map((phone) => (
                            <span key={`${phone.number}:${phone.channel}`}>
                              <a
                                href={`${phone.channel === "sms" ? "sms" : "tel"}:${phone.number}`}
                                aria-label={`${phone.channel === "sms" ? (fil ? "I-text" : "Text") : fil ? "Tawagan" : "Call"} ${hotline.name}: ${phone.sourceNumber}`}
                              >
                                {phone.sourceNumber}
                                {phone.channel === "sms" && " (SMS)"}
                              </a>
                              {phone.extensions.length > 0 &&
                                ` · ${fil ? "Hilingin ang extension" : "Request extension"}: ${phone.extensions.join(" / ")}`}
                            </span>
                          ))}
                        </li>
                      ))}
                    </ul>
                    <p className="scout-hotline-note">{hotlines.note}</p>
                  </>
                )}
              </>
            )}
          </div>
          {/* Tail: a rotated square on the bottom edge, pointing down at the duck */}
          <div
            aria-hidden="true"
            className="absolute -bottom-2 left-16 h-4 w-4 rotate-45 bg-[#eff4f8]"
          />
        </div>

        <div className="pointer-events-none self-start">
          {/* A hotline answer puts the duck on the phone; any other answer clears it. */}
          <ScoutCharacter
            size={220}
            weather={hotlines ? "phone" : askedWeather?.group}
          />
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
  warnings,
  area,
  live = false,
  onLive,
  onCloseLive,
  rain,
  showRain,
  onToggleRain,
  rainFailed,
}) {
  const [view, setView] = useState("assessment"),
    [forecastOpen, setForecastOpen] = useState(false),
    [todayOpen, setTodayOpen] = useState(false),
    [legendId, setLegendId] = useState(null);
  const panel = useRef(null),
    title = useRef(null),
    lastView = useRef(view),
    prepareButton = useRef(null),
    liveButton = useRef(null),
    text = copy[language];
  // Live sections expand above this button, which would otherwise leave the focused control off screen.
  useEffect(() => {
    if (live) liveButton.current?.scrollIntoView({ block: "center" });
  }, [live]);
  useEffect(() => {
    if (lastView.current !== view) {
      const returningToPrepare = view === "assessment" && lastView.current === "prepare";
      if (returningToPrepare) prepareButton.current?.focus();
      else title.current?.focus();
      if (!returningToPrepare) panel.current?.scrollTo({ top: 0 });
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
  const liveLabel = language === "fil" ? "Live na panahon" : "Live weather";
  const closeLiveLabel = language === "fil" ? "Bumalik sa mapa" : "Back to map";
  const forecastFeed = useLiveFeed(
    "forecast",
    area ? `?lat=${area.lat2}&lon=${area.lon2}` : "",
    60 * 60e3,
    Boolean(area),
  );
  const forecast =
    forecastFeed.envelope?.status !== "unavailable"
      ? forecastFeed.envelope
      : null;
  const currentNow =
    forecast && todayWeather(forecast, forecastFeed.now).current;
  const tomorrow =
    forecast && remainingForecastDays(forecast, forecastFeed.now)[1];
  const satelliteDescription =
    language === "fil"
      ? "Tingnan ang gumagalaw na larawan ng ulap at kamakailang tantiya ng ulan mula sa satellite."
      : "See moving cloud images and recent rainfall estimates from weather satellites.";
  const warningCount = warnings?.active ?? 0;
  const rowActions = {
    weather: {
      description: currentNow
        ? `${conditionLabel(currentNow.condition, language)}, ${value(currentNow.temp, "°C")}`
        : language === "fil"
          ? "Tingnan ang kasalukuyang kalagayan at detalye bawat oras ngayong araw."
          : "See current conditions and an hour-by-hour breakdown for today.",
      button: (
        <button
          type="button"
          className="live-weather-action"
          aria-expanded={todayOpen}
          onClick={() => setTodayOpen((open) => !open)}
        >
          {todayOpen
            ? language === "fil"
              ? "Itago ang panahon ngayon"
              : "Hide today's weather"
            : language === "fil"
              ? "Panahon ngayon"
              : "Today's weather"}
        </button>
      ),
    },
    forecast: {
      description:
        tomorrow?.rainChance != null
          ? language === "fil"
            ? `Ulan ${tomorrow.rainChance}% bukas`
            : `Rain ${tomorrow.rainChance}% tomorrow`
          : language === "fil"
            ? "Tingnan ang temperatura, ulan at hangin bawat araw sa susunod na 14 na araw."
            : "See daily temperature, rain and wind for the next 14 days.",
      button: (
        <button
          type="button"
          className="live-weather-action"
          aria-expanded={forecastOpen}
          onClick={() => setForecastOpen((open) => !open)}
        >
          {forecastOpen
            ? language === "fil"
              ? "Itago ang forecast"
              : "Hide forecast"
            : language === "fil"
              ? "14 araw na forecast"
              : "14-day forecast"}
        </button>
      ),
    },
    rainfall: {
      description: satelliteDescription,
      button: (
        <button
          ref={liveButton}
          type="button"
          className="live-weather-action"
          onClick={live ? onCloseLive : onLive}
        >
          {live ? closeLiveLabel : liveLabel}
          {!live && warningCount > 0 && (
            <span className="header-warning-badge">
              {language === "fil"
                ? ` · ${warningCount} babala`
                : ` · ${warningCount} warning${warningCount > 1 ? "s" : ""}`}
            </span>
          )}
        </button>
      ),
    },
  };
  const renderSection = (item) => (
    <section className={`assessment-section ${item.id}`} key={item.id}>
      <h2
        id={item.id === "warnings" ? "live-warnings-title" : undefined}
        ref={item.id === "warnings" ? title : undefined}
        tabIndex={item.id === "warnings" ? -1 : undefined}
      >
        {text[item.id]}
      </h2>
      {item.id === "warnings" ? (
        <WarningsPanel
          warnings={warnings}
          language={language}
          heading={false}
        />
      ) : (
        <div className="condition-row">
          <Icon name={item.icon} size={36} className="condition-icon" />
          <div className="condition-description">
            <p>{rowActions[item.id].description}</p>
          </div>
          <div className="condition-provenance">
            {rowActions[item.id].button}
          </div>
        </div>
      )}
      {todayOpen && item.id === "weather" && area && (
        <TodayPanel area={area} language={language} />
      )}
      {forecastOpen && item.id === "forecast" && area && (
        <ForecastPanel area={area} language={language} />
      )}
      {live && item.id === "rainfall" && (
        <RainfallPanel
          feed={rain}
          area={area}
          showRain={showRain}
          onToggle={onToggleRain}
          tilesFailed={rainFailed}
          language={language}
        />
      )}
    </section>
  );
  const placeName = location?.label?.split(",")[0];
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
          <h1 className="panel-place">{placeName}</h1>
          {renderSection(disconnectedConditions[0])}
          <div className="conditions-group">
            {disconnectedConditions.slice(1).map(renderSection)}
          </div>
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
                  <Fragment key={row.hazardId}>
                    <div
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
                        aria-expanded={legendId === row.hazardId}
                        onClick={() =>
                          setLegendId((open) =>
                            open === row.hazardId ? null : row.hazardId,
                          )
                        }
                      >
                        <Icon name="info" size={21} />
                      </button>
                    </div>
                    {legendId === row.hazardId && (
                      <>
                        <HazardLegend
                          release={session.release}
                          hazardId={row.hazardId}
                        />
                        <HazardSupport
                          facilityState={facilityState}
                          title={result.title}
                          location={location}
                          language={language}
                          onScout={() => setView("scout")}
                        />
                      </>
                    )}
                  </Fragment>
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
              ref={prepareButton}
              onClick={() => setView("prepare")}
            >
              <Icon name="clipboard" size={35} />
              <span>
                <strong>{text.prepare}</strong>
                <small>{prepareCopy[language].browse}</small>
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

      {view === "prepare" && (
        <PreparePanel
          language={language}
          location={location}
          headingRef={title}
          assessment={session.phase === "ready" && !session.error ? session.assessment : null}
          release={session.phase === "ready" && !session.error ? session.release : null}
        />
      )}
      <ScoutConversation
        facilityState={facilityState}
        key={`${session.release?.releaseId ?? "none"}:${session.assessment?.assessedAt ?? "none"}`}
        language={language}
        location={location}
        hidden={view !== "scout"}
        batangas={batangas}
        municipalityId={warnings?.municipalityId ?? null}
        session={session}
        onLive={() => {
          setView("assessment");
          setForecastOpen(true);
          if (!live) onLive();
        }}
      />
    </aside>
  );
}

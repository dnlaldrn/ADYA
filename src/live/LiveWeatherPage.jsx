import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import Icon from "../resident/Icon";
import { ResidentHeader } from "../resident/ResidentAssessment";
import { eoxTiles, eoxAttribution } from "../resident/mapBasemap";
import { useLiveFeed, minutesAgo } from "./useLiveFeed";
import ForecastPanel from "./ForecastPanel";
import RainfallPanel from "./RainfallPanel";
import WarningsPanel from "./WarningsPanel";
import { useWarnings } from "./useWarnings";
import { roundPoint } from "../../server/live/forecast.mjs";
import "../resident/resident.css";
import "./live.css";

maplibregl.setWorkerUrl(mapWorkerUrl);
const gibsAttribution =
  '<a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a> · Himawari AHI (JMA)';
const imergAttribution =
  '<a href="https://gpm.nasa.gov/data/imerg" target="_blank" rel="noopener">NASA GPM IMERG</a> via GIBS';
const text = {
  en: {
    title: "Live weather",
    clouds: "Live clouds (infrared satellite)",
    play: "Play cloud loop",
    pause: "Pause cloud loop",
    frame: "Cloud image time",
    updated: (m) => `Newest image ${m} min ago`,
    stale: "Stale",
    unavailable:
      "Live clouds unavailable. Satellite image times could not be checked.",
    tilesFailed: (t) => `Live clouds unavailable · last image ${t}`,
    offlineStill: (t) => `Last image ${t} · you're offline`,
    chooseLocation:
      "Choose a location in the header search to see its 14-day forecast.",
    mapFailed:
      "The map cannot be displayed on this device. Image times are listed above.",
    loading: "Checking the newest satellite images…",
    note: "Infrared images show cloud-top temperature. Brighter means colder, higher clouds. Images are not a forecast or a warning.",
    back: "Back to my assessment",
    backHome: "Back",
  },
  fil: {
    title: "Live na panahon",
    clouds: "Live na ulap (infrared satellite)",
    play: "I-play ang loop ng ulap",
    pause: "I-pause ang loop ng ulap",
    frame: "Oras ng larawan ng ulap",
    updated: (m) => `Pinakabagong larawan ${m} min ang nakalipas`,
    stale: "Luma na",
    unavailable:
      "Hindi available ang live na ulap. Hindi masuri ang oras ng mga satellite image.",
    tilesFailed: (t) =>
      `Hindi available ang live na ulap · huling larawan ${t}`,
    offlineStill: (t) => `Huling larawan ${t} · offline ka`,
    chooseLocation:
      "Pumili ng lokasyon sa paghahanap sa header para makita ang 14 araw na forecast.",
    mapFailed:
      "Hindi maipakita ang mapa sa device na ito. Nakalista sa itaas ang oras ng mga larawan.",
    loading: "Sinusuri ang pinakabagong satellite image…",
    note: "Ipinapakita ng infrared ang temperatura ng tuktok ng ulap. Mas maliwanag, mas malamig at mas mataas na ulap. Hindi ito forecast o babala.",
    back: "Bumalik sa aking assessment",
    backHome: "Bumalik",
  },
};
const clock = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function frameBudget(times) {
  const connection = navigator.connection;
  const slow =
    connection?.saveData ||
    /(^|-)(2g|3g)$/.test(connection?.effectiveType ?? "");
  return slow ? times.slice(-4) : times;
}

export default function LiveWeatherPage({
  location,
  language,
  onLanguage,
  onLocationChange,
  onBack,
}) {
  const t = text[language] ?? text.en;
  const { envelope, loading, now, offline } = useLiveFeed("satellite");
  const area = location ? roundPoint(location.lat, location.lon) : null;
  const warnings = useWarnings(location);
  const rain = useLiveFeed(
    "rainfall",
    area ? `?lat=${area.lat2}&lon=${area.lon2}` : "",
  );
  const [showRain, setShowRain] = useState(false);
  const [rainFailed, setRainFailed] = useState(false);
  const rainTiles =
    showRain && rain.envelope?.status !== "unavailable" && rain.envelope?.data
      ? rain.envelope.data.tiles.replace(
          "{time}",
          rain.envelope.data.times.at(-1),
        )
      : "";
  const container = useRef(null),
    mapRef = useRef(null);
  const [mapState, setMapState] = useState("loading");
  const [tilesFailed, setTilesFailed] = useState(false);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const times =
    envelope?.status !== "unavailable" && envelope?.data
      ? frameBudget(envelope.data.times)
      : [];
  const timesKey = times.join();

  useEffect(() => {
    let map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: {
          version: 8,
          sources: {
            eox: {
              type: "raster",
              tiles: [eoxTiles],
              tileSize: 256,
              maxzoom: 15,
              attribution: eoxAttribution,
            },
          },
          layers: [{ id: "eox", type: "raster", source: "eox" }],
        },
        center: [122, 12.3],
        zoom: 4.4,
        minZoom: 3,
        maxZoom: 9,
        attributionControl: false,
        pixelRatio: Math.min(window.devicePixelRatio, 1.5),
      });
      map.addControl(
        new maplibregl.AttributionControl({ compact: true }),
        "bottom-left",
      );
      map.on("load", () => setMapState("ready"));
      map.on("error", (event) => {
        const overlay =
          event.sourceId?.startsWith("clouds-") ||
          event.sourceId === "rainfall";
        // Offline, tiles outside the saved area are expected to be missing; the saved still stays shown.
        if (overlay && !navigator.onLine) return;
        if (event.sourceId?.startsWith("clouds-")) setTilesFailed(true);
        else if (event.sourceId === "rainfall") setRainFailed(true);
        else if (!map.isStyleLoaded()) setMapState("failed");
      });
      mapRef.current = map;
    } catch {
      // WebGL unavailable: the page keeps its text status.
      setMapState("failed"); // eslint-disable-line react-hooks/set-state-in-effect
    }
    return () => {
      mapRef.current = null;
      map?.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (mapState !== "ready" || !map) return;
    const template = envelope?.data?.tiles;
    const frames = timesKey ? timesKey.split(",") : [];
    frames.forEach((time, index) => {
      map.addSource(`clouds-${index}`, {
        type: "raster",
        tiles: [template.replace("{time}", time)],
        tileSize: 256,
        maxzoom: 6,
        attribution: gibsAttribution,
      });
      map.addLayer(
        {
          id: `clouds-${index}`,
          type: "raster",
          source: `clouds-${index}`,
          paint: { "raster-opacity": 0, "raster-fade-duration": 0 },
        },
        map.getLayer("rainfall") ? "rainfall" : undefined,
      );
    });
    setTilesFailed(false);
    setFrame(frames.length - 1);
    return () => {
      if (!mapRef.current) return;
      frames.forEach((_, index) => {
        map.removeLayer(`clouds-${index}`);
        map.removeSource(`clouds-${index}`);
      });
    };
    // timesKey captures every frame change; the template only changes with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapState, timesKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (mapState !== "ready" || !map) return;
    timesKey.split(",").forEach((_, index) => {
      if (map.getLayer(`clouds-${index}`))
        map.setPaintProperty(
          `clouds-${index}`,
          "raster-opacity",
          !tilesFailed && index === frame ? 0.8 : 0,
        );
    });
  }, [frame, tilesFailed, mapState, timesKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (mapState !== "ready" || !map || !rainTiles) return;
    map.addSource("rainfall", {
      type: "raster",
      tiles: [rainTiles],
      tileSize: 256,
      maxzoom: 6,
      attribution: imergAttribution,
    });
    map.addLayer({
      id: "rainfall",
      type: "raster",
      source: "rainfall",
      paint: { "raster-opacity": 0.85 },
    });
    setRainFailed(false);
    return () => {
      if (!mapRef.current) return;
      map.removeLayer("rainfall");
      map.removeSource("rainfall");
    };
  }, [mapState, rainTiles]);

  useEffect(() => {
    if (!playing || times.length < 2) return;
    const timer = setInterval(
      () => setFrame((value) => (value + 1) % times.length),
      700,
    );
    return () => clearInterval(timer);
  }, [playing, times.length]);

  const status = loading ? "loading" : (envelope?.status ?? "unavailable");
  const newest = times.at(-1);
  return (
    <div className="resident-app live-page">
      <ResidentHeader
        location={location}
        language={language}
        onLanguage={onLanguage}
        onLocationChange={onLocationChange}
      />
      <main className="live-main" id="live-weather">
        <div className="live-heading">
          <button type="button" className="live-back" onClick={onBack}>
            <Icon name="back" size={18} />
            {location ? t.back : t.backHome}
          </button>
          <h1>{t.title}</h1>
        </div>
        <WarningsPanel warnings={warnings} language={language} />
        <section className="live-clouds" aria-label={t.clouds}>
          <div
            className="live-map"
            ref={container}
            data-frame-count={times.length}
            data-rainfall={rainTiles ? "shown" : "hidden"}
          />
          {mapState === "failed" && (
            <p className="live-map-fallback" role="status">
              {t.mapFailed}
            </p>
          )}
          <div className="live-controls" data-status={status}>
            <h2>{t.clouds}</h2>
            {status === "loading" && <p role="status">{t.loading}</p>}
            {status === "unavailable" && (
              <p className="live-status-unavailable" role="status">
                {t.unavailable}
              </p>
            )}
            {newest && (
              <>
                <p role="status">
                  {status === "stale" && !offline && (
                    <strong className="live-stale">{t.stale} · </strong>
                  )}
                  {tilesFailed
                    ? t.tilesFailed(clock(newest))
                    : offline
                      ? t.offlineStill(clock(newest))
                      : t.updated(minutesAgo(newest, now))}
                </p>
                {times.length > 1 && (
                  <div className="live-player">
                    <button
                      type="button"
                      onClick={() => setPlaying((value) => !value)}
                      aria-label={playing ? t.pause : t.play}
                      aria-pressed={playing}
                      disabled={tilesFailed || mapState !== "ready"}
                    >
                      {playing ? "❚❚" : "▶"}
                    </button>
                    <input
                      type="range"
                      min="0"
                      max={times.length - 1}
                      value={Math.min(frame, times.length - 1)}
                      aria-label={t.frame}
                      aria-valuetext={clock(
                        times[Math.min(frame, times.length - 1)],
                      )}
                      disabled={tilesFailed || mapState !== "ready"}
                      onChange={(event) => {
                        setPlaying(false);
                        setFrame(Number(event.target.value));
                      }}
                    />
                    <output>
                      {clock(times[Math.min(frame, times.length - 1)])}
                    </output>
                  </div>
                )}
              </>
            )}
            <p className="live-note">{t.note}</p>
            <RainfallPanel
              feed={rain}
              area={area}
              showRain={showRain}
              onToggle={setShowRain}
              tilesFailed={rainFailed}
              language={language}
            />
            {area ? (
              <ForecastPanel area={area} language={language} />
            ) : (
              <p className="live-note">{t.chooseLocation}</p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import * as maplibregl from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { eoxTiles, eoxAttribution } from "../resident/mapBasemap";
import { useLiveFeed, minutesAgo } from "./useLiveFeed";
import "./live.css";

maplibregl.setWorkerUrl(mapWorkerUrl);
const gibsAttribution =
  '<a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a> · Himawari AHI (JMA)';
const imergAttribution =
  '<a href="https://gpm.nasa.gov/data/imerg" target="_blank" rel="noopener">NASA GPM IMERG</a> via GIBS';
const coastlineTiles =
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Coastlines_15m/default/default/GoogleMapsCompatible_Level13/{z}/{y}/{x}.png";
// PAGASA's published PAR corners as [lon, lat], closed back to the start.
const parCorners = [
  [115, 5],
  [115, 15],
  [120, 21],
  [120, 25],
  [135, 25],
  [135, 5],
  [115, 5],
];
const text = {
  en: {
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
    mapFailed:
      "The map cannot be displayed on this device. Image times are listed above.",
    loading: "Checking the newest satellite images…",
    note: "Infrared images show temperature. Grey is warmer: low cloud, land or sea. Colours are colder, higher cloud tops, which can mean strong storms. Images are not a forecast or a warning.",
    key: "Temperature colour key, from grey at 30°C through blue, green, yellow and red to purple at −90°C",
    warm: "30°C warm",
    cold: "−90°C cold",
    par: "Philippine Area of Responsibility (PAR)",
  },
  fil: {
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
    mapFailed:
      "Hindi maipakita ang mapa sa device na ito. Nakalista sa itaas ang oras ng mga larawan.",
    loading: "Sinusuri ang pinakabagong satellite image…",
    note: "Ipinapakita ng infrared ang temperatura. Ang abo ay mas mainit: mababang ulap, lupa o dagat. Ang mga kulay ay mas malamig at mas mataas na tuktok ng ulap, na maaaring mangahulugan ng malakas na bagyo. Hindi ito forecast o babala.",
    key: "Susi ng kulay ng temperatura, mula abo sa 30°C, sa asul, berde, dilaw at pula, hanggang lila sa −90°C",
    warm: "30°C mainit",
    cold: "−90°C malamig",
    par: "Philippine Area of Responsibility (PAR)",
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

export default function LiveCloudMap({
  language,
  rainEnvelope,
  showRain,
  onRainFailed,
  rightInset = 24,
}) {
  const t = text[language] ?? text.en;
  const { envelope, loading, now, offline } = useLiveFeed("satellite");
  const rainTiles =
    showRain && rainEnvelope?.status !== "unavailable" && rainEnvelope?.data
      ? rainEnvelope.data.tiles.replace(
          "{time}",
          rainEnvelope.data.times.at(-1),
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
    let map, observer;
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
            coastlines: {
              type: "raster",
              tiles: [coastlineTiles],
              tileSize: 256,
              maxzoom: 9,
            },
            par: {
              type: "geojson",
              data: {
                type: "Feature",
                properties: {},
                geometry: { type: "LineString", coordinates: parCorners },
              },
            },
          },
          layers: [
            {
              id: "eox",
              type: "raster",
              source: "eox",
              paint: { "raster-brightness-max": 0.5 },
            },
            {
              // The infrared image is opaque, so land is only visible through this outline. Brightness turns its dark lines white.
              id: "coastlines",
              type: "raster",
              source: "coastlines",
              paint: { "raster-brightness-min": 1, "raster-opacity": 0.8 },
            },
            {
              id: "par",
              type: "line",
              source: "par",
              paint: {
                "line-color": "#ffe14d",
                "line-width": 2,
                "line-dasharray": [4, 3],
              },
            },
          ],
        },
        bounds: [
          [115, 5],
          [135, 25],
        ],
        // Short maps need room for the camera even when the timeline or sheet takes most of the screen.
        fitBoundsOptions: {
          padding: matchMedia("(max-width: 760px)").matches
            ? { top: 16, right: 24, bottom: 16, left: 24 }
            : {
                top: Math.min(80, container.current.clientHeight / 4),
                right: rightInset,
                bottom: Math.min(214, container.current.clientHeight / 3),
                left: 24,
              },
        },
        minZoom: 3,
        maxZoom: 9,
        attributionControl: false,
        pixelRatio: Math.min(window.devicePixelRatio, 1.5),
      });
      map.addControl(
        new maplibregl.AttributionControl({ compact: true }),
        "top-left",
      );
      map.on("load", () => setMapState("ready"));
      map.on("error", (event) => {
        if (event.sourceId === "coastlines") return; // The imagery still works without its outline.
        const overlay =
          event.sourceId?.startsWith("clouds-") ||
          event.sourceId === "rainfall";
        // Offline, tiles outside the saved area are expected to be missing; the saved still stays shown.
        if (overlay && !navigator.onLine) return;
        if (event.sourceId?.startsWith("clouds-")) setTilesFailed(true);
        else if (event.sourceId === "rainfall") onRainFailed(true);
        else if (!map.isStyleLoaded()) setMapState("failed");
      });
      mapRef.current = map;
      // The assessment panel can collapse beside this map without a window resize.
      observer = new ResizeObserver(() => map.resize());
      observer.observe(container.current);
    } catch {
      // WebGL unavailable: the page keeps its text status.
      setMapState("failed"); // eslint-disable-line react-hooks/set-state-in-effect
    }
    return () => {
      observer?.disconnect();
      mapRef.current = null;
      map?.remove();
    };
    // The first frame's padding only matters at creation; later sheet changes must not rebuild the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onRainFailed]);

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
        map.getLayer("rainfall") ? "rainfall" : "coastlines",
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
          !tilesFailed && index === frame ? 1 : 0,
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
    map.addLayer(
      {
        id: "rainfall",
        type: "raster",
        source: "rainfall",
        paint: { "raster-opacity": 0.85 },
      },
      "coastlines",
    );
    onRainFailed(false);
    return () => {
      if (!mapRef.current) return;
      map.removeLayer("rainfall");
      map.removeSource("rainfall");
    };
  }, [mapState, rainTiles, onRainFailed]);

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
                  {playing ? <Pause size={18} /> : <Play size={18} />}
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
        <div className="live-key" role="img" aria-label={t.key}>
          <span className="live-key-bar" />
          <span className="live-key-ends" aria-hidden="true">
            <span>{t.warm}</span>
            <span>{t.cold}</span>
          </span>
        </div>
        <p className="live-par-key">{t.par}</p>
        <p className="live-note">{t.note}</p>
      </div>
    </section>
  );
}

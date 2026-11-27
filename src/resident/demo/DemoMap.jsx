import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import Icon from "../Icon";
import CriticalFacilities from "../CriticalFacilities";
import { copy, getZoomContext } from "./fixtures";
import { makeDemoCells, demoBoundary } from "../demoGeometry";
import { basemapAttribution } from "../mapProducts";
import {
  installMapTerrain,
  terrainSourceId,
  terrainShadeId,
} from "../mapTerrain";

const styleUrl = "https://tiles.openfreemap.org/styles/liberty";
maplibregl.setWorkerUrl(mapWorkerUrl);
const groups = [
  [
    "weatherGroup",
    [
      ["warnings", "Official warnings (sample)"],
      ["weather", "Current weather (sample)"],
      ["forecast", "Forecast rainfall (sample)"],
      ["rainfall", "Satellite-estimated rainfall (sample)"],
    ],
  ],
  [
    "susceptibilityGroup",
    [
      ["flood", "Flood susceptibility (sample)"],
      ["landslide", "Rain-induced landslide (sample)"],
      ["surge", "Storm surge (sample)"],
    ],
  ],
  [
    "context",
    [
      ["rivers", "Rivers and water bodies"],
      ["roads", "Major roads"],
      ["boundaries", "Barangay boundaries (sample)"],
      ["facilities", "Critical facilities"],
    ],
  ],
];
const translatedLabels = {
  warnings: "Mga opisyal na babala (halimbawa)",
  weather: "Kasalukuyang panahon (halimbawa)",
  forecast: "Pagtataya ng pag-ulan (halimbawa)",
  rainfall: "Pag-ulan mula sa satellite (halimbawa)",
  flood: "Flood susceptibility (halimbawa)",
  landslide: "Rain-induced landslide (halimbawa)",
  surge: "Storm surge (halimbawa)",
  rivers: "Mga ilog at katubigan",
  roads: "Mga pangunahing kalsada",
  boundaries: "Hangganan ng barangay (halimbawa)",
  facilities: "Mga kritikal na pasilidad",
};

export default function DemoMap({
  facilityState,
  location,
  layers,
  onLayerChange,
  language = "en",
  confirmation = false,
  onAdjust,
}) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [settled, setSettled] = useState(false);
  const [mapError, setMapError] = useState("");
  const [retry, setRetry] = useState(0);
  const [layersOpen, setLayersOpen] = useState(
    () => !confirmation && window.innerWidth > 760,
  );
  const [legendOpen, setLegendOpen] = useState(
    () => !confirmation && window.innerWidth > 1200,
  );
  const [zoom, setZoom] = useState(13.1);
  const [tilted, setTilted] = useState(false);
  const [terrainState, setTerrainState] = useState("inactive");
  const adjustRef = useRef(onAdjust);
  const text = copy[language];
  const context = getZoomContext(zoom);
  const activeHazard = layers.landslide
    ? "Rain-induced landslide"
    : layers.surge
      ? "Storm surge"
      : layers.flood
        ? "Flood susceptibility"
        : null;
  const rainfallFill = layers.rainfall || layers.forecast;
  const reduceMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    adjustRef.current = onAdjust;
  }, [onAdjust]);
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 1200px)");
    const onViewportChange = (event) => {
      if (event.matches) {
        setLayersOpen(false);
        setLegendOpen(false);
      }
    };
    narrow.addEventListener("change", onViewportChange);
    return () => narrow.removeEventListener("change", onViewportChange);
  }, []);

  useEffect(() => {
    let map;
    let disposeTerrain;
    let resizeObserver;
    let disposed = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      if (!disposed && !map?.isStyleLoaded())
        setMapError(
          "The basemap is taking longer to load. Your assessment is still available.",
        );
    }, 15000);

    async function initialize() {
      try {
        const response = await fetch(styleUrl, { signal: controller.signal });
        if (!response.ok) throw new Error("Basemap style unavailable");
        const style = await response.json();
        if (disposed) return;
        if (style.sources.openmaptiles)
          style.sources.openmaptiles.attribution = basemapAttribution;
        // ADYA owns the zoom threshold; upstream extrusion layers must not render twice.
        style.layers = style.layers.filter(
          (layer) => layer.type !== "fill-extrusion",
        );
        for (const layer of style.layers) {
          if (layer.type === "background")
            layer.paint["background-color"] = "#e4e9ec";
          if (layer.type === "fill" && /water/.test(layer.id))
            layer.paint["fill-color"] = "#96d9f5";
          if (
            layer.type === "fill" &&
            /park|wood|landcover|grass/.test(layer.id)
          )
            layer.paint["fill-color"] = "#b7d9c2";
          if (layer.type === "fill" && /building/.test(layer.id))
            layer.paint["fill-color"] = "#d1d8dd";
          if (layer.type === "symbol" && layer.paint?.["text-color"])
            layer.paint["text-color"] = "#14354d";
          if (
            layer.type === "line" &&
            /road|highway|motorway/.test(layer.id) &&
            !/rail|path|dash/.test(layer.id)
          )
            layer.paint["line-color"] = /casing/.test(layer.id)
              ? "#d1d9df"
              : "#ffffff";
          if (layer.type === "fill" && /residential/.test(layer.id))
            layer.paint["fill-color"] = "#e6eaed";
        }
        map = new maplibregl.Map({
          container: container.current,
          style,
          center: [
            location.lon - (confirmation ? 0 : 0.008),
            location.lat + (confirmation ? 0 : 0.002),
          ],
          zoom: 13.1,
          pitch: 0,
          attributionControl: false,
          maxPitch: 60,
          pixelRatio: Math.min(window.devicePixelRatio, 1.5),
        });
        mapRef.current = map;
        resizeObserver = new ResizeObserver(() => {
          if (!disposed) map.resize();
        });
        resizeObserver.observe(container.current);
        map.addControl(
          new maplibregl.AttributionControl({ compact: true }),
          "bottom-left",
        );
        map.on("load", () => {
          if (disposed) return;
          disposeTerrain = installMapTerrain(map, setTerrainState);
          setTilted(map.getPitch() > 0);
          if (!confirmation) {
            const attribution = map
              .getContainer()
              .querySelector(".maplibregl-ctrl-attrib");
            attribution?.classList.remove("maplibregl-compact-show");
            attribution?.removeAttribute("open");
          }
          const firstLabel = map
            .getStyle()
            .layers.find((layer) => layer.type === "symbol")?.id;
          map.addSource("demo-cells", {
            type: "geojson",
            data: makeDemoCells(),
          });
          map.addSource("demo-boundary", {
            type: "geojson",
            data: demoBoundary,
          });
          map.addLayer(
            {
              id: "demo-flood",
              type: "fill",
              source: "demo-cells",
              paint: {
                "fill-color": [
                  "match",
                  ["get", "severity"],
                  4,
                  "#00629e",
                  3,
                  "#219ded",
                  2,
                  "#68c7ff",
                  "#bee5fa",
                ],
                "fill-opacity": 0.56,
              },
            },
            firstLabel,
          );
          map.addLayer(
            {
              id: "demo-landslide",
              type: "fill",
              source: "demo-cells",
              filter: ["==", ["get", "corridor"], 1],
              layout: { visibility: "none" },
              paint: {
                "fill-color": [
                  "match",
                  ["get", "severity"],
                  4,
                  "#885333",
                  3,
                  "#b57e44",
                  2,
                  "#dcac6f",
                  "#eed3a6",
                ],
                "fill-opacity": 0.55,
              },
            },
            firstLabel,
          );
          map.addLayer(
            {
              id: "demo-rainfall",
              type: "fill",
              source: "demo-cells",
              layout: { visibility: "none" },
              paint: { "fill-color": "#586eac", "fill-opacity": 0.24 },
            },
            firstLabel,
          );
          map.addLayer(
            {
              id: "demo-boundaries",
              type: "line",
              source: "demo-boundary",
              paint: {
                "line-color": "#117abc",
                "line-width": 1.7,
                "line-dasharray": [3, 2],
              },
            },
            firstLabel,
          );
          const building = map
            .getStyle()
            .layers.find((layer) => layer["source-layer"] === "building");
          if (building) {
            map.addLayer(
              {
                id: "adya-buildings",
                type: "fill-extrusion",
                source: building.source,
                "source-layer": "building",
                minzoom: 15,
                paint: {
                  "fill-extrusion-color": "#aebfca",
                  "fill-extrusion-height": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    15,
                    0,
                    16,
                    ["coalesce", ["get", "render_height"], 0],
                  ],
                  "fill-extrusion-base": [
                    "coalesce",
                    ["get", "render_min_height"],
                    0,
                  ],
                  "fill-extrusion-opacity": 1,
                },
              },
              firstLabel,
            );
          }
          const pin = document.createElement("div");
          pin.className = "resident-pin";
          pin.innerHTML =
            '<svg width="38" height="48" viewBox="0 0 38 48" aria-hidden="true"><path d="M19 46S3 27 3 19a16 16 0 1 1 32 0c0 8-16 27-16 27Z" fill="#ffd23f" stroke="#102e43" stroke-width="2"/><circle cx="19" cy="18" r="6" fill="#102e43"/></svg>';
          const label = document.createElement("span");
          label.textContent = location.label.split(",")[0];
          pin.appendChild(label);
          markerRef.current = new maplibregl.Marker({
            element: pin,
            anchor: "bottom",
            draggable: confirmation,
          })
            .setLngLat([location.lon, location.lat])
            .addTo(map);
          markerRef.current.on("dragend", () => {
            const point = markerRef.current.getLngLat();
            adjustRef.current?.({ lat: point.lat, lon: point.lng });
          });
          setReady(true);
          setMapError("");
          clearTimeout(timeout);
        });
        map.on("zoomend", () => setZoom(map.getZoom()));
        map.on("movestart", () => setSettled(false));
        map.on("idle", () => {
          if (disposed) return;
          setSettled(true);
        });
        map.on("pitch", () => setTilted(map.getPitch() > 0));
        map.on("click", (event) => {
          if (confirmation)
            adjustRef.current?.({
              lat: event.lngLat.lat,
              lon: event.lngLat.lng,
            });
        });
        map.on("error", (event) => {
          if ([terrainSourceId, terrainShadeId].includes(event.sourceId))
            return;
          if (!disposed && !map.isStyleLoaded())
            setMapError(
              "Map data could not be loaded. The text assessment remains available.",
            );
          else if (event.error?.message?.includes("WebGL"))
            setMapError(
              "3D rendering is unavailable on this device. The text assessment remains available.",
            );
        });
      } catch (error) {
        if (!disposed && error.name !== "AbortError")
          setMapError(
            "The basemap is unavailable. Your confirmed location and text assessment are still available.",
          );
      }
    }
    initialize();
    return () => {
      disposed = true;
      controller.abort();
      clearTimeout(timeout);
      resizeObserver?.disconnect();
      disposeTerrain?.();
      markerRef.current = null;
      mapRef.current = null;
      map?.remove();
    };
    // Location changes update the mounted map through the separate effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retry, confirmation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    markerRef.current?.setLngLat([location.lon, location.lat]);
    const label = markerRef.current?.getElement().querySelector("span");
    if (label) label.textContent = location.label.split(",")[0];
  }, [location, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const [id, visible] of [
      ["demo-flood", layers.flood],
      ["demo-landslide", layers.landslide],
      ["demo-boundaries", layers.boundaries],
      ["demo-rainfall", layers.rainfall || layers.forecast],
    ]) {
      if (map.getLayer(id))
        map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    }
    for (const layer of map.getStyle().layers) {
      if (layer.id.startsWith("demo-")) continue;
      if (/water/.test(layer.id) && ["fill", "line"].includes(layer.type))
        map.setLayoutProperty(
          layer.id,
          "visibility",
          layers.rivers ? "visible" : "none",
        );
      if (/road|highway|motorway/.test(layer.id) && layer.type === "line")
        map.setLayoutProperty(
          layer.id,
          "visibility",
          layers.roads ? "visible" : "none",
        );
    }
  }, [layers, ready]);

  function retryMap() {
    setReady(false);
    setMapError("");
    setRetry((value) => value + 1);
  }
  function toggleLayers() {
    if (window.innerWidth <= 1200) setLegendOpen(false);
    setLayersOpen((value) => !value);
  }
  function toggleLegend() {
    if (window.innerWidth <= 1200) setLayersOpen(false);
    setLegendOpen((value) => !value);
  }
  function moveMap(action) {
    const map = mapRef.current;
    if (!map) return;
    const duration = reduceMotion() ? 0 : 350;
    if (action === "recenter")
      map.easeTo({
        center: [location.lon, location.lat],
        zoom: 13.1,
        pitch: 0,
        bearing: 0,
        duration,
      });
    if (action === "in") map.zoomIn({ duration });
    if (action === "out") map.zoomOut({ duration });
    if (action === "tilt") map.easeTo({ pitch: tilted ? 0 : 45, duration });
  }

  return (
    <section
      className={`resident-map ${confirmation ? "confirmation-map" : ""}`}
      aria-label="Location assessment map"
      data-terrain-state={terrainState}
      data-map-level={context.level}
      data-map-zoom={zoom.toFixed(1)}
      data-map-pitch={tilted ? "tilted" : "top-down"}
      data-map-settled={settled}
    >
      <div className="map-canvas" ref={container} />
      {!ready && !mapError && (
        <div className="map-loading" role="status">
          <span className="loading-spinner" />
          Loading the map…
          <small>The assessment does not depend on the basemap.</small>
        </div>
      )}
      {mapError && (
        <div className="map-fallback" role="status">
          <Icon name="map" size={40} />
          <strong>Map unavailable</strong>
          <p>{mapError}</p>
          <p>{location.label}</p>
          <button className="primary-button" onClick={retryMap}>
            Retry map
          </button>
        </div>
      )}
      {layersOpen && (
        <div className="map-layer-panel">
          <button
            className="layer-heading"
            aria-expanded={layersOpen}
            onClick={() => setLayersOpen(false)}
          >
            {text.layers}
            <Icon name="chevron" size={19} className="rotate" />
          </button>
          {groups.map(([heading, items]) => (
            <fieldset key={heading}>
              <legend>{text[heading]}</legend>
              {items.map(([id, label]) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={layers[id]}
                    onChange={(event) =>
                      onLayerChange(id, event.target.checked)
                    }
                  />
                  {language === "fil" ? translatedLabels[id] : label}
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      )}
      {ready && (
        <div className="map-zoom-controls">
          <button onClick={() => moveMap("in")} aria-label="Zoom in">
            <Icon name="plus" />
          </button>
          <button onClick={() => moveMap("out")} aria-label="Zoom out">
            <Icon name="minus" />
          </button>
          <button
            onClick={() => moveMap("tilt")}
            aria-label={tilted ? "Return to top-down view" : "Tilt map"}
            aria-pressed={tilted}
          >
            <Icon name="tilt" />
          </button>
        </div>
      )}
      {!confirmation && (
        <>
          {legendOpen && (
            <div className="map-legend">
              <div className="legend-title">
                <strong>
                  Legend (
                  {activeHazard ||
                    (rainfallFill
                      ? "Rainfall (sample)"
                      : "No susceptibility fill")}
                  )
                </strong>
                <span className="sample-tag">DEMO DATA</span>
              </div>
              {activeHazard && activeHazard !== "Storm surge" ? (
                <div className="legend-swatches">
                  {["Very high", "High", "Medium", "Low"].map(
                    (label, index) => (
                      <div key={label}>
                        <span
                          style={{
                            background: (layers.landslide
                              ? ["#885333", "#b57e44", "#dcac6f", "#eed3a6"]
                              : ["#005281", "#36a8ed", "#76cdff", "#d1eafb"])[
                              index
                            ],
                          }}
                        />
                        <p>
                          {label}
                          <br />
                          (sample)
                        </p>
                      </div>
                    ),
                  )}
                  <div>
                    <span className="boundary-swatch" />
                    <p>
                      Barangay boundary
                      <br />
                      (sample)
                    </p>
                  </div>
                </div>
              ) : (
                <p className="legend-empty">
                  {activeHazard === "Storm surge"
                    ? "Storm-surge coverage is unavailable."
                    : rainfallFill
                      ? "Illustrative rainfall geometry only. No rain-rate or accumulation measurements are represented."
                      : "Choose a susceptibility layer to view its legend."}
                </p>
              )}
            </div>
          )}
          <div className="map-bottom-controls">
            {ready && layers.facilities && (
              <CriticalFacilities
                facilityState={facilityState}
                mapRef={mapRef}
                location={location}
                language={language}
              />
            )}
            {ready && (
              <div className="map-detail-caption" role="status">
                <span className="detail-dot" />
                {terrainState === "loading"
                  ? "Loading 3D terrain…"
                  : terrainState === "available"
                    ? `3D terrain · ${activeHazard ? `${activeHazard} (sample)` : "No susceptibility layer selected"}`
                    : terrainState === "unavailable"
                      ? "Terrain unavailable · Flat map and hazard layers remain available"
                      : context.level === "detailed"
                        ? "Neighborhood detail · Buildings depend on basemap data"
                        : context.level === "regional"
                          ? "Regional view · Weather context"
                          : "Local view · Tilt map for 3D mountains"}
              </div>
            )}
            <details className="map-toolbar" open>
              <summary
                aria-label="Map toolbar"
                title="Show or hide map toolbar"
              >
                <Icon name="chevron" size={20} />
              </summary>
              <button
                title="Layers"
                aria-pressed={layersOpen}
                onClick={toggleLayers}
              >
                <Icon name="layers" />
                <span className="map-tool-label">Layers</span>
              </button>
              <button
                title="Legend"
                aria-pressed={legendOpen}
                onClick={toggleLegend}
              >
                <Icon name="map" />
                <span className="map-tool-label">Legend</span>
              </button>
              <button
                title="Recenter"
                onClick={() => moveMap("recenter")}
                disabled={!ready}
              >
                <Icon name="target" />
                <span className="map-tool-label">Recenter</span>
              </button>
            </details>
          </div>
          {(layers.warnings || layers.weather || layers.surge) && (
            <div className="layer-availability" role="status">
              {layers.surge ? "Storm-surge coverage unavailable. " : ""}
              {layers.warnings || layers.weather
                ? "Sample weather and warnings have no map geometry. See the assessment."
                : ""}
            </div>
          )}
        </>
      )}
    </section>
  );
}

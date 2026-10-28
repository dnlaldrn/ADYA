import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import Icon from "./Icon";
import CriticalFacilities from "./CriticalFacilities";
import { copy, getZoomContext } from "./assessment";
import {
  installMapProducts,
  palettes,
  veryLowPalette,
  basemapAttribution,
} from "./mapProducts";
import { buildLegend, titles } from "./presentation";
import { flatScenarios, pickScenario } from "../../shared/hazard-contract.mjs";
import {
  installMapTerrain,
  terrainSourceId,
  terrainShadeId,
} from "./mapTerrain";
import { setSatelliteBasemap, satelliteSourceId } from "./mapBasemap";

maplibregl.setWorkerUrl(mapWorkerUrl);
const protocol = new Protocol();
maplibregl.addProtocol("pmtiles", protocol.tile);
const styleUrl = "https://tiles.openfreemap.org/styles/liberty";
const controls = [
  [
    "weatherGroup",
    [
      ["warnings", "Official warnings"],
      ["weather", "Current weather"],
      ["forecast", "Forecast rainfall"],
      ["rainfall", "Satellite-estimated rainfall"],
    ],
  ],
  [
    "susceptibilityGroup",
    [
      ["flood", "Flood susceptibility"],
      ["landslide", "Landslide susceptibility"],
      ["surge", "Storm surge"],
    ],
  ],
  [
    "context",
    [
      ["rivers", "Rivers and water bodies"],
      ["roads", "Major roads"],
      ["boundaries", "Batangas pilot boundary"],
    ],
  ],
];

export default function ResidentMap({
  facilityState,
  location,
  onLocationChange,
  release,
  layers,
  onLayerChange,
  language = "en",
}) {
  const container = useRef(null),
    mapRef = useRef(null),
    markerRef = useRef(null),
    productsRef = useRef(null);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [zoom, setZoom] = useState(13.1),
    [tilted, setTilted] = useState(false),
    [settled, setSettled] = useState(false);
  const [layersOpen, setLayersOpen] = useState(() => innerWidth > 760),
    [legendOpen, setLegendOpen] = useState(() => innerWidth > 1200),
    [statuses, setStatuses] = useState({});
  const [placingPin, setPlacingPin] = useState(false);
  const [terrainState, setTerrainState] = useState("inactive");
  const [satellite, setSatellite] = useState(() => {
    try {
      return sessionStorage.getItem("adya-basemap") === "satellite";
    } catch {
      return false;
    }
  });
  const [basemapNotice, setBasemapNotice] = useState("");
  const pinMode = useRef(false),
    pinButton = useRef(null),
    locationHandler = useRef({ onLocationChange, language });
  const context = getZoomContext(zoom),
    text = copy[language],
    active = ["flood", "landslide", "surge"].find((id) => layers[id]) ?? null;
  const legend = buildLegend(release, active);
  useEffect(() => {
    locationHandler.current = { onLocationChange, language };
  }, [onLocationChange, language]);
  function setPinMode(enabled) {
    pinMode.current = enabled;
    setPlacingPin(enabled);
    if (enabled) {
      setLayersOpen(false);
      setLegendOpen(false);
      mapRef.current?.getCanvas().focus();
    } else pinButton.current?.focus();
  }
  function placePin(lngLat) {
    const point = lngLat.wrap(),
      handler = locationHandler.current;
    setPinMode(false);
    handler.onLocationChange?.({
      lat: point.lat,
      lon: point.lng,
      label: `${handler.language === "fil" ? "Piniling lokasyon" : "Pinned location"}, ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`,
    });
  }
  useEffect(() => {
    const narrow = matchMedia("(max-width:1200px)");
    const close = (event) => {
      if (event.matches) {
        setLayersOpen(false);
        setLegendOpen(false);
      }
    };
    narrow.addEventListener("change", close);
    return () => narrow.removeEventListener("change", close);
  }, []);
  useEffect(() => {
    let map,
      observer,
      disposeTerrain,
      disposed = false;
    const abort = new AbortController();
    const timeout = setTimeout(() => {
      if (!disposed && !map?.isStyleLoaded())
        setError(
          "The basemap is taking longer to load. The text assessment remains available.",
        );
    }, 15000);
    async function initialize() {
      try {
        const response = await fetch(styleUrl, { signal: abort.signal });
        if (!response.ok) throw new Error("Basemap unavailable");
        const style = await response.json();
        if (disposed) return;
        if (style.sources.openmaptiles)
          style.sources.openmaptiles.attribution = basemapAttribution;
        style.layers = style.layers.filter(
          (layer) => layer.type !== "fill-extrusion",
        );
        for (const layer of style.layers) {
          if (layer.type === "background")
            layer.paint = { "background-color": "#e4e9ec" };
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
        }
        map = new maplibregl.Map({
          container: container.current,
          style,
          center: [location.lon - 0.008, location.lat + 0.002],
          zoom: 13.1,
          pitch: 0,
          attributionControl: false,
          maxPitch: 60,
          pixelRatio: Math.min(window.devicePixelRatio, 1.5),
        });
        mapRef.current = map;
        observer = new ResizeObserver(() => {
          if (!disposed) map.resize();
        });
        observer.observe(container.current);
        map.addControl(
          new maplibregl.AttributionControl({ compact: true }),
          "bottom-left",
        );
        map.on("load", () => {
          if (disposed) return;
          disposeTerrain = installMapTerrain(map, setTerrainState);
          setTilted(map.getPitch() > 0);
          const attribution = map
            .getContainer()
            .querySelector(".maplibregl-ctrl-attrib");
          attribution?.classList.remove("maplibregl-compact-show");
          attribution?.removeAttribute("open");
          const firstLabel = map
            .getStyle()
            .layers.find((layer) => layer.type === "symbol")?.id;
          const building = map
            .getStyle()
            .layers.find((layer) => layer["source-layer"] === "building");
          if (building)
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
          })
            .setLngLat([location.lon, location.lat])
            .addTo(map);
          setReady(true);
          setError("");
          clearTimeout(timeout);
        });
        map.on("zoomend", () => setZoom(map.getZoom()));
        map.on("pitch", () => setTilted(map.getPitch() > 0));
        map.on("movestart", () => setSettled(false));
        map.on("idle", () => {
          if (disposed) return;
          setSettled(true);
        });
        map.on("click", (event) => {
          if (pinMode.current) placePin(event.lngLat);
        });
        map.on("error", (event) => {
          if ([terrainSourceId, terrainShadeId].includes(event.sourceId))
            return;
          if (event.sourceId === satelliteSourceId) {
            setSatellite(false);
            setBasemapNotice(
              "Satellite imagery unavailable · Showing the street map instead.",
            );
            return;
          }
          if (
            !disposed &&
            (!map.isStyleLoaded() || /WebGL/.test(event.error?.message))
          )
            setError(
              "Map rendering is unavailable. Your selected point and text assessment remain available.",
            );
        });
      } catch (error) {
        if (!disposed && error.name !== "AbortError")
          setError(
            "The basemap is unavailable. Your selected point and text assessment remain available.",
          );
      }
    }
    initialize();
    return () => {
      disposed = true;
      abort.abort();
      clearTimeout(timeout);
      observer?.disconnect();
      disposeTerrain?.();
      productsRef.current?.dispose();
      productsRef.current = null;
      markerRef.current = null;
      mapRef.current = null;
      map?.remove();
    };
    // Camera and point survive release refresh; a new search remounts this workspace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retry]);
  useLayoutEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    productsRef.current?.dispose();
    productsRef.current = null;
    if (!release) return;
    try {
      productsRef.current = installMapProducts(map, release, {
        onStatus: (id, state) =>
          setStatuses((current) => ({
            ...current,
            [`${release.releaseId}:${id}`]: state,
          })),
      });
    } catch {
      // A synchronous MapLibre source rejection must expose its external failure once.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      for (const hazard of release.hazards)
        setStatuses((current) => ({
          ...current,
          [`${release.releaseId}:${hazard.hazardId}`]: "error",
        }));
    }
    return () => {
      productsRef.current?.dispose();
      productsRef.current = null;
    };
  }, [ready, release]);
  useLayoutEffect(() => {
    productsRef.current?.setVisible(active);
    productsRef.current?.setBoundaryVisible(layers.boundaries);
  }, [active, layers.boundaries, release, ready]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const layer of map.getStyle().layers) {
      if (layer.id.startsWith("adya-")) continue;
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
  useEffect(() => {
    if (ready && mapRef.current) setSatelliteBasemap(mapRef.current, satellite);
    try {
      sessionStorage.setItem("adya-basemap", satellite ? "satellite" : "map");
    } catch {
      // Storage may be blocked; the choice then lasts only for this map.
    }
  }, [satellite, ready]);
  function move(action) {
    const map = mapRef.current;
    if (!map) return;
    const duration = matchMedia("(prefers-reduced-motion:reduce)").matches
      ? 0
      : 350;
    if (action === "in") map.zoomIn({ duration });
    if (action === "out") map.zoomOut({ duration });
    if (action === "tilt") map.easeTo({ pitch: tilted ? 0 : 45, duration });
    if (action === "recenter")
      map.easeTo({
        center: [location.lon, location.lat],
        zoom: 13.1,
        pitch: 0,
        bearing: 0,
        duration,
      });
  }
  const productError =
    active && statuses[`${release?.releaseId}:${active}`] === "error";
  return (
    <section
      className="resident-map"
      aria-label="Location assessment map"
      data-pin-mode={placingPin ? "placing" : "idle"}
      onKeyDown={(event) => {
        if (!pinMode.current) return;
        if (event.key === "Escape") {
          event.preventDefault();
          setPinMode(false);
        }
        if (
          event.key === "Enter" &&
          event.target === mapRef.current?.getCanvas()
        ) {
          event.preventDefault();
          placePin(mapRef.current.getCenter());
        }
      }}
      data-terrain-state={terrainState}
      data-basemap={satellite ? "satellite" : "map"}
      data-release-id={release?.releaseId ?? ""}
      data-layer-state={
        active
          ? (statuses[`${release?.releaseId}:${active}`] ?? "loading")
          : "inactive"
      }
      data-map-level={context.level}
      data-map-zoom={zoom.toFixed(1)}
      data-map-pitch={tilted ? "tilted" : "top-down"}
      data-map-settled={settled}
    >
      <div className="map-canvas" ref={container} />
      {placingPin && (
        <div className="map-pin-help" id="pin-placement-help" role="status">
          {language === "fil"
            ? "I-tap o i-click ang mapa para ilagay ang pin."
            : "Tap or click the map to place your pin."}
          <small>
            {language === "fil"
              ? "Pindutin muli ang button para kanselahin."
              : "Click Drop pin again to cancel."}
          </small>
          <span className="sr-only">
            Use arrow keys to pan. Enter selects the map center. Escape cancels.
          </span>
        </div>
      )}
      {!ready && !error && (
        <div className="map-loading" role="status">
          <span className="loading-spinner" />
          Loading the map…
          <small>The assessment does not depend on the basemap.</small>
        </div>
      )}
      {error && (
        <div className="map-fallback" role="status">
          <Icon name="map" size={40} />
          <strong>Map unavailable</strong>
          <p>{error}</p>
          <p>{location.label}</p>
          <button
            className="primary-button"
            onClick={() => {
              setReady(false);
              setError("");
              setRetry((value) => value + 1);
            }}
          >
            Retry map
          </button>
        </div>
      )}
      {layersOpen && (
        <div className="map-layer-panel">
          <button
            className="layer-heading"
            onClick={() => setLayersOpen(false)}
            aria-expanded={layersOpen}
          >
            {text.layers}
            <Icon name="chevron" size={19} />
          </button>
          {controls.map(([group, items]) => (
            <fieldset key={group}>
              <legend>{text[group]}</legend>
              {items.map(([id, label]) => {
                const disconnected = [
                  "warnings",
                  "weather",
                  "forecast",
                  "rainfall",
                ].includes(id);
                return (
                  <label key={id}>
                    <input
                      type="checkbox"
                      checked={Boolean(layers[id])}
                      disabled={
                        disconnected ||
                        (["flood", "landslide", "surge", "boundaries"].includes(
                          id,
                        ) &&
                          !release)
                      }
                      onChange={(event) =>
                        onLayerChange(id, event.target.checked)
                      }
                    />
                    {label}
                    {disconnected ? " · Unavailable" : ""}
                  </label>
                );
              })}
            </fieldset>
          ))}
        </div>
      )}
      {ready && (
        <div className="map-zoom-controls">
          <button onClick={() => move("in")} aria-label="Zoom in">
            <Icon name="plus" />
          </button>
          <button onClick={() => move("out")} aria-label="Zoom out">
            <Icon name="minus" />
          </button>
          <button
            onClick={() => move("tilt")}
            aria-label={tilted ? "Return to top-down view" : "Tilt map"}
            aria-pressed={tilted}
          >
            <Icon name="tilt" />
          </button>
        </div>
      )}
      {legendOpen && (
        <div className="map-legend">
          <div className="legend-title">
            <strong>
              Legend ({active ? titles[active] : "No susceptibility fill"})
            </strong>
          </div>
          {legend.length ? (
            <>
              <div className="legend-swatches hazard-legend">
                {legend.map((entry) => (
                  <div key={entry.displayClass}>
                    <span
                      style={{
                        background: entry.veryLow
                          ? veryLowPalette[active]
                          : palettes[active][Number(entry.paletteKey) - 1],
                      }}
                    />
                    <p>{entry.displayClass}</p>
                  </div>
                ))}
              </div>
              <p>
                {
                  pickScenario(
                    release.hazards.find((h) => h.hazardId === active),
                  ).scenario.meaning
                }
              </p>
              {legend[0]?.veryLow ? (
                <p>
                  Very low: inside NOAH&apos;s mapped area with no hazard zone.
                  Where levels overlap, the higher level is shown. Not a
                  guarantee of safety.
                </p>
              ) : flatScenarios(release.hazards).some((h) =>
                h.sourceRecords.some((r) => r.usage === "demo"),
              ) ? (
                <p>
                  <span className="nodata-key" /> Crosshatch: conflicting source
                  classifications. Evaluated coverage is unknown.
                </p>
              ) : (
                <p>
                  <span className="coverage-key" /> Diagonal hatch: verified
                  coverage.
                  <br />
                  <span className="nodata-key" /> Crosshatch: explicit nodata.
                </p>
              )}
              {!legend[0]?.veryLow && (
                <p>
                  Overlays and uncolored areas do not establish a classification
                  or safety.
                </p>
              )}
            </>
          ) : (
            <p className="legend-empty">
              {release
                ? "Choose a susceptibility layer."
                : "Verified hazard map products are unavailable."}
            </p>
          )}
        </div>
      )}
      <div className="map-bottom-controls">
        {ready && (
          <CriticalFacilities
            facilityState={facilityState}
            mapRef={mapRef}
            location={location}
            language={language}
            pinMode={pinMode}
          />
        )}
        {ready && (
          <div className="map-detail-caption" role="status">
            {satellite &&
              (language === "fil"
                ? "Satellite: Sentinel-2 Cloudless 2024 · hindi live · "
                : "Satellite: Sentinel-2 Cloudless 2024 · not live · ")}
            {terrainState === "loading"
              ? "Loading 3D terrain…"
              : terrainState === "available"
                ? `3D terrain · ${active ? titles[active] : "No susceptibility layer selected"}`
                : terrainState === "unavailable"
                  ? "Terrain unavailable · Flat map and hazard layers remain available"
                  : context.level === "detailed"
                    ? "Neighborhood detail · Buildings depend on basemap data"
                    : context.level === "regional"
                      ? "Regional view · Weather integrations unavailable"
                      : "Local view · Tilt map for 3D mountains"}
          </div>
        )}
        <details className="map-toolbar" open>
          <summary aria-label="Map toolbar" title="Show or hide map toolbar">
            <Icon name="chevron" size={20} />
          </summary>
          <button
            title="Layers"
            aria-pressed={layersOpen}
            onClick={() => {
              if (innerWidth <= 1200) setLegendOpen(false);
              setLayersOpen((value) => !value);
            }}
          >
            <Icon name="layers" />
            <span className="map-tool-label">Layers</span>
          </button>
          <button
            title="Legend"
            aria-pressed={legendOpen}
            onClick={() => {
              if (innerWidth <= 1200) setLayersOpen(false);
              setLegendOpen((value) => !value);
            }}
          >
            <Icon name="map" />
            <span className="map-tool-label">Legend</span>
          </button>
          <button
            title="Satellite"
            disabled={!ready}
            aria-pressed={satellite}
            onClick={() => {
              setBasemapNotice("");
              setSatellite((value) => !value);
            }}
          >
            <Icon name="satellite" />
            <span className="map-tool-label">Satellite</span>
          </button>
          <button
            title="Recenter"
            disabled={!ready}
            onClick={() => move("recenter")}
          >
            <Icon name="target" />
            <span className="map-tool-label">Recenter</span>
          </button>
          <button
            className="map-pin-button"
            ref={pinButton}
            title={language === "fil" ? "Maglagay ng pin" : "Drop pin"}
            disabled={!ready || Boolean(error) || !onLocationChange}
            aria-pressed={placingPin}
            aria-describedby={placingPin ? "pin-placement-help" : undefined}
            onClick={() => setPinMode(!placingPin)}
          >
            <Icon name="pin" size={20} />
            <span className="map-pin-label">
              {language === "fil" ? "Maglagay ng pin" : "Drop pin"}
            </span>
          </button>
        </details>
      </div>
      {basemapNotice && (
        <div className="layer-availability" role="status">
          {basemapNotice}
        </div>
      )}
      {productError && (
        <div className="layer-availability" role="status">
          {titles[active]} layer error. Empty map areas do not establish no
          hazard.
          <button
            onClick={() => {
              setReady(false);
              setRetry((value) => value + 1);
            }}
          >
            Retry layer
          </button>
        </div>
      )}
    </section>
  );
}

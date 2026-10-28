import { shortenAttribution } from "./presentation.js";
import { flatScenarios } from "../../shared/hazard-contract.mjs";

export const palettes = {
  flood: ["#bee5fa", "#68c7ff", "#219ded", "#00629e"],
  landslide: ["#eed3a6", "#dcac6f", "#b57e44", "#885333"],
  surge: ["#bee5fa", "#68c7ff", "#219ded", "#00629e"],
};
// Paler than each hazard's Low colour: verified coverage with no mapped hazard zone.
export const veryLowPalette = {
  flood: "#e9f6fd",
  landslide: "#f6ecdc",
  surge: "#e9f6fd",
};
export const basemapAttribution =
  '<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';

export function installMapProducts(
  map,
  manifest,
  { onStatus = () => {} } = {},
) {
  const sources = [],
    layers = [],
    owners = new Map(),
    states = new Map(),
    selected = Object.fromEntries(
      manifest.hazards.map((h) => [h.hazardId, h.defaultScenario]),
    );
  const firstLabel = map
    .getStyle()
    .layers.find((layer) => layer.type === "symbol")?.id;
  function status(sourceId, state) {
    if (states.get(sourceId) === "error" && state !== "error") return;
    states.set(sourceId, state);
    report(owners.get(sourceId));
  }
  // Hidden scenario layers never load, so a hazard's status reflects only its selected scenario.
  function report({ hazardId, scenarioId }) {
    if (scenarioId !== selected[hazardId]) return;
    const componentStates = [...owners]
      .filter(
        ([, owner]) =>
          owner.hazardId === hazardId && owner.scenarioId === scenarioId,
      )
      .map(([id]) => states.get(id));
    onStatus(
      hazardId,
      componentStates.includes("error")
        ? "error"
        : componentStates.every((value) => value === "available")
          ? "available"
          : "loading",
    );
  }
  function disposeProducts() {
    for (const layer of layers)
      if (map.getLayer(layer.id)) map.removeLayer(layer.id);
    for (const id of sources) if (map.getSource(id)) map.removeSource(id);
  }
  function pattern(kind) {
    const id = `adya-${kind}-pattern`;
    if (!map.hasImage(id)) {
      const data = new Uint8Array(8 * 8 * 4);
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++)
          if (
            (x + y) % 8 < 2 ||
            (["nodata", "ambiguity"].includes(kind) && (x - y + 8) % 8 < 2)
          )
            data.set([72, 88, 99, 190], (y * 8 + x) * 4);
      map.addImage(id, { width: 8, height: 8, data });
    }
    return id;
  }
  function add(product, hazardId, pkg) {
    const scenarioId = pkg?.scenario.id;
    const id = `adya-${manifest.releaseId}-${hazardId}-${scenarioId ? scenarioId + "-" : ""}${product.componentId}`;
    owners.set(id, { hazardId, scenarioId });
    sources.push(id);
    layers.push({ id, hazardId, scenarioId, kind: product.kind });
    const origin = globalThis.location?.origin ?? "http://localhost";
    map.addSource(id, {
      type: "vector",
      url: `pmtiles://${new URL(product.url, origin).href}`,
      attribution: shortenAttribution(product.attribution),
      minzoom: product.minzoom,
      maxzoom: product.maxzoom,
    });
    if (product.kind === "boundary")
      map.addLayer(
        {
          id,
          type: "line",
          source: id,
          "source-layer": product.sourceLayer,
          layout: { visibility: "visible" },
          paint: {
            "line-color": "#117abc",
            "line-width": 1.7,
            "line-dasharray": [3, 2],
          },
        },
        firstLabel,
      );
    else if (product.kind === "hazard") {
      const legend = pkg.legend;
      const byClass = new Map();
      for (const entry of legend) {
        const color = palettes[hazardId][Number(entry.paletteKey) - 1];
        if (
          byClass.has(entry.displayClass) &&
          byClass.get(entry.displayClass) !== color
        )
          throw new Error("Conflicting reviewed class colors");
        byClass.set(entry.displayClass, color);
      }
      const colors = [...byClass].flat();
      map.addLayer(
        {
          id,
          type: "fill",
          source: id,
          "source-layer": product.sourceLayer,
          layout: { visibility: "none" },
          filter: [
            "in",
            ["get", "displayClass"],
            ["literal", legend.map((entry) => entry.displayClass)],
          ],
          paint: {
            "fill-color": [
              "match",
              ["get", "displayClass"],
              ...colors,
              "rgba(0,0,0,0)",
            ],
            "fill-opacity": 0.56,
          },
        },
        firstLabel,
      );
      if (
        pkg.sourceRecords.some((r) => r.usage === "demo")
      ) {
        const ambiguityId = id + "-ambiguity";
        layers.push({ id: ambiguityId, hazardId, scenarioId, kind: "hazard" });
        map.addLayer(
          {
            id: ambiguityId,
            type: "fill",
            source: id,
            "source-layer": product.sourceLayer,
            layout: { visibility: "none" },
            filter: ["==", ["get", "displayAmbiguity"], true],
            paint: {
              "fill-pattern": pattern("ambiguity"),
              "fill-opacity": 0.8,
            },
          },
          firstLabel,
        );
      }
    } else if (
      product.kind === "coverage" &&
      pkg?.sourceRecords.some(
        (r) =>
          product.componentId === `${r.componentId}-coverage` &&
          r.rules.noIntersectionClass,
      )
    ) {
      // Very low: verified coverage drawn beneath this component's hazard colours.
      const hazardLayer = layers.find(
        (layer) =>
          layer.kind === "hazard" &&
          layer.id === id.replace(/-coverage$/, ""),
      );
      map.addLayer(
        {
          id,
          type: "fill",
          source: id,
          "source-layer": product.sourceLayer,
          layout: { visibility: "none" },
          paint: { "fill-color": veryLowPalette[hazardId], "fill-opacity": 0.56 },
        },
        hazardLayer?.id ?? firstLabel,
      );
    } else
      map.addLayer(
        {
          id,
          type: "fill",
          source: id,
          "source-layer": product.sourceLayer,
          layout: { visibility: "none" },
          paint: {
            "fill-pattern": pattern(product.kind),
            "fill-opacity": product.kind === "nodata" ? 0.65 : 0.25,
          },
        },
        firstLabel,
      );
    status(id, "loading");
  }
  try {
    for (const pkg of flatScenarios(manifest.hazards))
      for (const product of pkg.products) add(product, pkg.hazardId, pkg);
    add(manifest.pilotBoundary.product, "boundary");
  } catch (error) {
    for (const id of sources) onStatus(owners.get(id).hazardId, "error");
    disposeProducts();
    throw error;
  }
  const errors = (event) => {
    if (owners.has(event.sourceId)) status(event.sourceId, "error");
  };
  const loaded = (event) => {
    if (owners.has(event.sourceId) && event.isSourceLoaded)
      status(event.sourceId, "available");
  };
  map.on("error", errors);
  map.on("sourcedata", loaded);
  return {
    setVisible(hazardId, scenarioId) {
      const hazard = manifest.hazards.find((h) => h.hazardId === hazardId);
      if (hazard)
        selected[hazardId] = hazard.scenarios.some(
          (s) => s.scenario.id === scenarioId,
        )
          ? scenarioId
          : hazard.defaultScenario;
      for (const layer of layers)
        if (layer.kind !== "boundary" && map.getLayer(layer.id))
          map.setLayoutProperty(
            layer.id,
            "visibility",
            layer.hazardId === hazardId &&
              layer.scenarioId === selected[hazardId]
              ? "visible"
              : "none",
          );
      if (hazard) report({ hazardId, scenarioId: selected[hazardId] });
    },
    setBoundaryVisible(enabled) {
      for (const layer of layers)
        if (layer.kind === "boundary" && map.getLayer(layer.id))
          map.setLayoutProperty(
            layer.id,
            "visibility",
            enabled ? "visible" : "none",
          );
    },
    dispose() {
      map.off("error", errors);
      map.off("sourcedata", loaded);
      disposeProducts();
    },
  };
}

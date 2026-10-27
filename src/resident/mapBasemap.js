export const satelliteSourceId = "adya-satellite";
export const eoxTiles =
  "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg";
export const eoxAttribution =
  '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2024 by EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2024, CC BY-NC-SA 4.0)';

// Imagery sits above the vector fills but below terrain shading, hazard layers, roads and labels.
export function setSatelliteBasemap(map, enabled) {
  if (!map.getSource(satelliteSourceId)) {
    if (!enabled) return;
    map.addSource(satelliteSourceId, {
      type: "raster",
      tiles: [eoxTiles],
      tileSize: 256,
      maxzoom: 15,
      attribution: eoxAttribution,
    });
    const before = map
      .getStyle()
      .layers.find(
        (layer) =>
          layer.id.startsWith("adya-") ||
          ["line", "symbol", "fill-extrusion", "hillshade"].includes(
            layer.type,
          ),
      )?.id;
    map.addLayer(
      { id: satelliteSourceId, type: "raster", source: satelliteSourceId },
      before,
    );
  }
  map.setLayoutProperty(
    satelliteSourceId,
    "visibility",
    enabled ? "visible" : "none",
  );
}

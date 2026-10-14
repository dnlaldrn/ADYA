export const terrainSourceId = 'adya-terrain';
export const terrainShadeId = 'adya-terrain-shade';

export function installMapTerrain(map, onStatus) {
  let enabled = false, failed = false, timeout;
  onStatus('inactive');
  function unavailable() {
    if (!enabled || failed) return;
    failed = true;
    clearTimeout(timeout);
    map.setTerrain(null);
    if (map.getLayer(terrainShadeId)) map.removeLayer(terrainShadeId);
    for (const id of [terrainSourceId, terrainShadeId]) if (map.getSource(id)) map.removeSource(id);
    onStatus('unavailable');
  }
  const errors = event => { if ([terrainSourceId, terrainShadeId].includes(event.sourceId)) unavailable(); };
  const loaded = event => {
    if (enabled && !failed && event.sourceId === terrainSourceId && event.tile?.dem && event.isSourceLoaded) {
      clearTimeout(timeout);
      onStatus('available');
    }
  };
  function pitch() {
    const next = map.getPitch() > 0;
    if (next === enabled) return;
    enabled = next;
    clearTimeout(timeout);
    if (!enabled) {
      map.setTerrain(null);
      if (map.getLayer(terrainShadeId)) map.setLayoutProperty(terrainShadeId, 'visibility', 'none');
      onStatus('inactive');
      return;
    }
    failed = false;
    onStatus('loading');
    timeout = setTimeout(unavailable, 15000);
    try {
      const source = {
        type: 'raster-dem', url: 'https://tiles.mapterhorn.com/tilejson.json',
        // Higher zooms have regional coverage only; reuse the global elevation tiles.
        encoding: 'terrarium', tileSize: 512, maxzoom: 12,
      };
      for (const id of [terrainSourceId, terrainShadeId]) if (!map.getSource(id)) map.addSource(id, source);
      if (!map.getLayer(terrainShadeId)) {
        const firstOverlay = map.getStyle().layers.find(layer => layer.id.startsWith('demo-') || layer.id.startsWith('adya-') || ['line', 'symbol', 'fill-extrusion'].includes(layer.type))?.id;
        map.addLayer({ id: terrainShadeId, type: 'hillshade', source: terrainShadeId, paint: {
          'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#344c46', 'hillshade-highlight-color': '#ffffff',
        } }, firstOverlay);
      }
      map.setLayoutProperty(terrainShadeId, 'visibility', 'visible');
      map.setTerrain({ source: terrainSourceId, exaggeration: 1 });
    } catch { unavailable(); }
  }
  map.on('pitch', pitch);
  map.on('error', errors);
  map.on('sourcedata', loaded);
  return () => {
    clearTimeout(timeout);
    map.off('pitch', pitch);
    map.off('error', errors);
    map.off('sourcedata', loaded);
  };
}

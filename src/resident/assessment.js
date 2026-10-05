export function getZoomContext(zoom) { return { level: zoom >= 15 ? 'detailed' : zoom >= 11 ? 'local' : 'regional', showBuildings: zoom >= 15, pitch: 0 }; }
export const initialLayers = { warnings: false, weather: false, forecast: false, rainfall: false, flood: true, landslide: false, surge: false, rivers: true, roads: true, boundaries: true };
export function getAutomaticLayers(zoom, layers, availability = {}) {
  const regional = getZoomContext(zoom).level === 'regional';
  return { ...layers, warnings: Boolean(layers.warnings && availability.warnings), weather: Boolean(layers.weather && availability.weather), rainfall: Boolean(layers.rainfall && availability.rainfall), forecast: Boolean(regional && availability.forecast), flood: Boolean(!regional && availability.flood), landslide: false, surge: false };
}
export function setHazardLayer(layers, id, enabled) {
  const next = { ...layers, [id]: enabled };
  if (enabled && ['flood', 'landslide', 'surge'].includes(id)) for (const hazard of ['flood', 'landslide', 'surge']) next[hazard] = hazard === id;
  return next;
}
export const susceptibilityNote = 'Susceptibility does not mean an event is happening now.';
export const copy = {
  en: { warnings: 'Official warnings', weather: 'Current weather', forecast: 'Forecast weather & rainfall', rainfall: 'Recent satellite-estimated rainfall', susceptibility: 'Long-term susceptibility', layers: 'Map layers', weatherGroup: 'Weather and warnings', susceptibilityGroup: 'Susceptibility', context: 'Map context', another: 'Check another location', prepare: 'Prepare', scout: 'Ask Scout', back: 'Back to assessment', note: susceptibilityNote },
  fil: { warnings: 'Mga opisyal na babala', weather: 'Kasalukuyang panahon', forecast: 'Pagtataya ng panahon at pag-ulan', rainfall: 'Tinatayang kamakailang pag-ulan mula sa satellite', susceptibility: 'Pangmatagalang susceptibility', layers: 'Mga layer ng mapa', weatherGroup: 'Panahon at mga babala', susceptibilityGroup: 'Susceptibility', context: 'Konteksto ng mapa', another: 'Suriin ang ibang lokasyon', prepare: 'Maghanda', scout: 'Magtanong kay Scout', back: 'Bumalik sa assessment', note: 'Ang susceptibility ay hindi nangangahulugang may nangyayaring sakuna ngayon.' },
};

export const demoLocation = { lat: 14.6537, lon: 121.0493, label: 'Diliman, Quezon City', sample: true };
const demoPlaces = [demoLocation, { lat: 14.676, lon: 121.0437, label: 'Quezon City, Metro Manila', sample: true }];

export function getDemoCandidates(query) {
  const term = query.trim().toLowerCase();
  return term ? demoPlaces.filter(place => place.label.toLowerCase().includes(term)) : [];
}

export function getZoomContext(zoom) {
  return { level: zoom >= 15 ? 'detailed' : zoom >= 11 ? 'local' : 'regional', showBuildings: zoom >= 15, pitch: 0 };
}

export const initialLayers = { warnings: false, weather: false, forecast: false, rainfall: false, flood: true, landslide: false, surge: false, rivers: true, roads: true, boundaries: true };
export function getAutomaticLayers(zoom, layers) {
  const regional = getZoomContext(zoom).level === 'regional';
  return { ...layers, forecast: regional, flood: !regional, landslide: false, surge: false };
}
export function setHazardLayer(layers, id, enabled) {
  const next = { ...layers, [id]: enabled };
  if (enabled && ['flood', 'landslide', 'surge'].includes(id)) {
    for (const hazard of ['flood', 'landslide', 'surge']) next[hazard] = hazard === id;
  }
  return next;
}

export const conditions = [
  { id: 'warnings', heading: 'Official warnings', title: 'Sample warning · Demo only', description: 'This is sample information to illustrate how an official warning may appear. Not an actual warning.', icon: 'warning', type: 'Official warning', state: 'available', sample: true },
  { id: 'weather', heading: 'Current weather', title: 'Forecast-derived · Sample', description: 'Light to moderate rain (sample)', icon: 'rain', type: 'Forecast-derived conditions', state: 'available', sample: true },
  { id: 'forecast', heading: 'Forecast weather & rainfall', title: 'Sample forecast', description: 'Increased chance of heavy rain (sample) within the next 24–72 hours.', icon: 'chart', type: 'Forecast', state: 'available', sample: true },
  { id: 'rainfall', heading: 'Recent satellite-estimated rainfall', title: 'Sample estimate', description: 'Accumulated rainfall (sample): 50–100 mm in the past 24 hours.', icon: 'satellite', type: 'Satellite-estimated rainfall', state: 'available', sample: true },
];

export const hazards = [
  { id: 'flood', title: 'Flood', description: 'Sample classification', classification: 'Medium', icon: 'flood', type: 'Modeled susceptibility', state: 'available', sample: true },
  { id: 'landslide', title: 'Rain-induced landslide', description: 'Sample classification', classification: 'Low', icon: 'mountain', type: 'Modeled susceptibility', state: 'available', sample: true },
  { id: 'surge', title: 'Storm surge', description: 'Unavailable', classification: 'Unavailable', icon: 'wave', type: 'Modeled susceptibility', state: 'unavailable', sample: true },
];

export const sampleTime = 'Oct 26, 2024 · 10:00 AM (PHT)';
export const susceptibilityNote = 'Susceptibility does not mean an event is happening now.';

export const copy = {
  en: { warnings: 'Official warnings', weather: 'Current weather', forecast: 'Forecast weather & rainfall', rainfall: 'Recent satellite-estimated rainfall', susceptibility: 'Long-term susceptibility', layers: 'Map layers', weatherGroup: 'Weather and warnings', susceptibilityGroup: 'Susceptibility', context: 'Map context', another: 'Check another location', prepare: 'Prepare', scout: 'Ask Scout', back: 'Back to assessment', banner: 'DEMONSTRATION DATA · UI MOCKUP', bannerText: 'Sample information only. Not real-time or operational data.', note: susceptibilityNote },
  fil: { warnings: 'Mga opisyal na babala', weather: 'Kasalukuyang panahon', forecast: 'Pagtataya ng panahon at pag-ulan', rainfall: 'Tinatayang kamakailang pag-ulan mula sa satellite', susceptibility: 'Pangmatagalang susceptibility', layers: 'Mga layer ng mapa', weatherGroup: 'Panahon at mga babala', susceptibilityGroup: 'Susceptibility', context: 'Konteksto ng mapa', another: 'Suriin ang ibang lokasyon', prepare: 'Maghanda', scout: 'Magtanong kay Scout', back: 'Bumalik sa assessment', banner: 'DEMONSTRASYONG DATOS · UI MOCKUP', bannerText: 'Halimbawang impormasyon lamang. Hindi real-time o operasyonal na datos.', note: 'Ang susceptibility ay hindi nangangahulugang may nangyayaring sakuna ngayon.' },
};

export function getScoutReply(message) {
  if (/safe|evacuat|rescue|medical|collapse|route|ligtas/i.test(message)) return 'I cannot confirm safety, choose an evacuation route, predict structural failure, or provide rescue or medical instructions. This assessment contains demonstration data. Follow current instructions from your barangay or LGU and consult the responsible official agency.';
  if (/flood|baha/i.test(message)) return 'The sample flood classification is medium. This is an illustrative long-term susceptibility result, not a report of flooding now. No agency dataset is connected, so it cannot be used to assess this location’s actual flood susceptibility. Open Flood source & details to see what is missing.';
  if (/unavailable|missing|kulang/i.test(message)) return 'Storm-surge susceptibility is unavailable in this demonstration. No validated official warning, weather, rainfall, or hazard provider is connected. Missing information does not mean low susceptibility or safety.';
  if (/prepar|steps|handa/i.test(message)) return 'Reviewed preparedness guidance is not yet available. Open Prepare for the four guidance phases and the official agency learning resources. I cannot supply unreviewed safety instructions.';
  return 'I can explain the sample flood result, identify unavailable information, or show where preparation resources will appear. I only use the displayed demonstration assessment; I do not have live conditions or a connected AI service.';
}

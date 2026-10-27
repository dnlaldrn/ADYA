const layer = 'Himawari_AHI_Band13_Clean_Infrared';
const base = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best`;

export const satelliteFeed = {
  feed: 'satellite',
  kind: 'imagery',
  source: {
    agency: 'NASA GIBS / JMA',
    dataset: 'Himawari AHI Band 13 Clean Infrared',
    url: 'https://earthdata.nasa.gov/gibs',
    license: 'NASA open data; attribution required',
  },
};
// Measured 2026-10-27: newest frame typically 25–55 min behind real time.
export const satelliteFreshness = { cadenceMs: 10 * 60e3, staleMs: 60 * 60e3, unavailableMs: 3 * 3600e3 };
export const frameCount = 12;

// GIBS Domains reply lists time ranges like "start/end/PT10M,start/end/PT10M"; gaps between ranges are real missing frames.
export function parseDomainTimes(xml) {
  const domain = /<Domain>([^<]+)<\/Domain>/.exec(xml)?.[1];
  if (!domain) throw new Error('GIBS domain missing');
  const times = [];
  for (const range of domain.split(',')) {
    const [start, end = start, period = 'PT10M'] = range.trim().split('/');
    const minutes = Number(/^PT(\d+)M$/.exec(period)?.[1]);
    const from = Date.parse(start), to = Date.parse(end);
    if (!minutes || Number.isNaN(from) || Number.isNaN(to) || to < from) throw new Error('GIBS domain malformed');
    for (let t = from; t <= to; t += minutes * 60e3) times.push(new Date(t).toISOString().replace('.000Z', 'Z'));
  }
  return times;
}

export async function loadSatellite(fetchText, now = Date.now()) {
  const iso = t => new Date(t).toISOString().slice(0, 19) + 'Z';
  const xml = await fetchText(`${base}/1.0.0/${layer}/default/GoogleMapsCompatible_Level6/all/${iso(now - 4 * 3600e3)}--${iso(now)}.xml`);
  const times = parseDomainTimes(xml).slice(-frameCount);
  if (!times.length) throw new Error('No GIBS frames in window');
  return {
    issuedAt: times.at(-1),
    data: { times, tiles: `${base}/${layer}/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`, maxzoom: 6 },
  };
}

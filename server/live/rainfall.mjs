import { parseDomainTimes } from './satellite.mjs';
import { decodePalettedPng } from './png.mjs';

const layer = 'IMERG_Precipitation_Rate_30min';
const base = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best';
export const rainfallTiles = `${base}/${layer}/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`;
export const colormapUrl = 'https://gibs.earthdata.nasa.gov/colormaps/v1.3/GPM_Precipitation_Rate.xml';
export const legendUrl = 'https://gibs.earthdata.nasa.gov/legends/GPM_Precipitation_Rate_H.svg';

export const rainfallFeed = {
  feed: 'rainfall',
  kind: 'observed',
  source: {
    agency: 'NASA GPM / GIBS',
    dataset: 'IMERG Early Run precipitation rate, 30-minute average (satellite estimate)',
    url: 'https://gpm.nasa.gov/data/imerg',
    license: 'NASA open data; attribution requested',
  },
};
// Measured 2026-10-27: newest half hour typically 5–6 h behind real time.
export const rainfallFreshness = { cadenceMs: 30 * 60e3, staleMs: 8 * 3600e3, unavailableMs: 24 * 3600e3 };

// Colormap classes: palette index == ColorMapEntry ref. 0 = no data, 1 = below 0.1 mm/h.
export function parseColormap(xml) {
  const classes = new Map();
  for (const [, attrs] of xml.matchAll(/<ColorMapEntry\s([^>]*)\/>/g)) {
    const ref = Number(/\bref="(\d+)"/.exec(attrs)?.[1]);
    if (!Number.isInteger(ref)) continue;
    if (/\bnodata="true"/.test(attrs)) { classes.set(ref, { state: 'nodata' }); continue; }
    const range = /\bvalue="\[([^,]+),([^)\]]+)[)\]]"/.exec(attrs);
    if (!range) continue;
    const min = range[1] === '-INF' ? null : Number(range[1]), max = range[2] === '+INF' ? null : Number(range[2]);
    classes.set(ref, min === null ? { state: 'below', max } : { state: 'rain', min, max });
  }
  if (classes.get(0)?.state !== 'nodata' || classes.get(1)?.state !== 'below' || classes.size < 50) throw new Error('IMERG colormap malformed');
  return classes;
}

export function pixelOf(lat, lon, z) {
  const size = 256 * 2 ** z, rad = (lat * Math.PI) / 180;
  const px = ((lon + 180) / 360) * size;
  const py = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * size;
  return { col: Math.floor(px / 256), row: Math.floor(py / 256), x: Math.floor(px % 256), y: Math.floor(py % 256) };
}

export async function loadRainfallFrames(fetchText, now = Date.now()) {
  const iso = t => new Date(t).toISOString().slice(0, 19) + 'Z';
  const xml = await fetchText(`${base}/1.0.0/${layer}/default/GoogleMapsCompatible_Level6/all/${iso(now - 24 * 3600e3)}--${iso(now)}.xml`);
  const newest = parseDomainTimes(xml).at(-1);
  if (!newest) throw new Error('No IMERG frames in window');
  return { issuedAt: newest, data: { times: [newest], tiles: rainfallTiles, maxzoom: 6, legend: legendUrl } };
}

// Reads the class under the rounded point from the z6 tile of the newest half hour.
export function readPoint(tilePng, classes, { lat2, lon2 }) {
  const { x, y } = pixelOf(lat2, lon2, 6);
  const index = decodePalettedPng(tilePng).at(x, y);
  const found = classes.get(index);
  if (!found) throw new Error(`Unknown IMERG class ${index}`);
  return { area: { lat2, lon2 }, ...found };
}

export const tileUrlFor = (time, { lat2, lon2 }) => {
  const { col, row } = pixelOf(lat2, lon2, 6);
  return rainfallTiles.replace('{time}', time).replace('{z}/{y}/{x}', `6/${row}/${col}`);
};

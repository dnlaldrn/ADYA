// Web Mercator tiles covering a radius around a point, for the offline map area.
export function tilesAround(lat, lon, radiusKm, zooms) {
  const dLat = radiusKm / 110.574;
  const dLon = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  const tiles = [];
  for (const z of zooms) {
    const [x0, y0] = tileOf(lat + dLat, lon - dLon, z);
    const [x1, y1] = tileOf(lat - dLat, lon + dLon, z);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) tiles.push({ z, x, y });
  }
  return tiles;
}

export function tileOf(lat, lon, z) {
  const n = 2 ** z;
  const rad = (lat * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n,
  );
  const clamp = (v) => Math.min(n - 1, Math.max(0, v));
  return [clamp(x), clamp(y)];
}

export const fillTemplate = (template, { z, x, y }) =>
  template.replace("{z}", z).replace("{x}", x).replace("{y}", y);

// Cache key for one PMTiles byte range; the service worker serves it back for the same Range header.
export function rangeKey(url, start, end) {
  const key = new URL(url, globalThis.location?.origin ?? "http://localhost");
  key.searchParams.set("adya-range", `${start}-${end}`);
  return key.href;
}

export function parseRange(header) {
  const match = /^bytes=(\d+)-(\d+)$/.exec(header ?? "");
  return match ? [Number(match[1]), Number(match[2])] : null;
}

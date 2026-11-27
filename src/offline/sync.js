import { flatScenarios } from "../../shared/hazard-contract.mjs";
import { PMTiles } from "pmtiles";
import { roundPoint } from "../../server/live/forecast.mjs";
import { eoxTiles } from "../resident/mapBasemap.js";
import { makeBundle, placeNameOf, tileCachePrefix } from "./bundle.js";
import { tilesAround, fillTemplate, rangeKey } from "./tiles.js";
import { readSavedFacilities } from "./facilities.js";

export const basemapStyleUrl = "https://tiles.openfreemap.org/styles/liberty";
const areaKm = 5,
  areaZooms = [10, 11, 12, 13, 14, 15],
  philippines = { lat: 12.8, lon: 121.5, km: 950, zooms: [4, 5, 6] },
  budgetBytes = 30e6,
  minFreeBytes = 60e6;

// Caches one PMTiles byte range per request so the service worker can answer the same Range offline.
class RecordingSource {
  constructor(url, cache, fetchImpl) {
    Object.assign(this, { url, cache, fetchImpl });
  }
  getKey() {
    return this.url;
  }
  async getBytes(offset, length, signal) {
    const end = offset + length - 1;
    const response = await this.fetchImpl(this.url, {
      signal,
      headers: { range: `bytes=${offset}-${end}` },
    });
    if (!response.ok) throw new Error(`Archive range ${response.status}`);
    const data = await response.arrayBuffer();
    const etag = response.headers.get("etag") ?? undefined;
    await this.cache.put(
      rangeKey(this.url, offset, end),
      new Response(data, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Length": String(data.byteLength),
          ...(etag ? { ETag: etag } : {}),
        },
      }),
    );
    this.bytes = (this.bytes ?? 0) + data.byteLength;
    return { data, etag };
  }
}

function hazardZooms(product) {
  const from = Math.min(Math.max(product.minzoom, 10), product.maxzoom);
  const to = Math.min(product.maxzoom, 15);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

async function basemapRequests(fetchJson, area) {
  const style = await fetchJson(basemapStyleUrl);
  const source = style.sources?.openmaptiles;
  const tilejson = source?.url ? await fetchJson(source.url) : source;
  const zooms = tilejson?.tiles?.[0]
    ? areaZooms.filter((z) => z <= (tilejson.maxzoom ?? 14))
    : [];
  const fonts = new Set(
    style.layers
      .map((layer) => layer.layout?.["text-font"])
      .filter(
        (font) =>
          Array.isArray(font) && font.every((f) => typeof f === "string"),
      )
      .map((font) => font.join(",")),
  );
  const sprites = (
    Array.isArray(style.sprite)
      ? style.sprite.map((s) => s.url)
      : [style.sprite]
  ).filter(Boolean);
  return [
    ...[basemapStyleUrl, source?.url]
      .filter(Boolean)
      .map((url) => ({ url, z: 0 })),
    ...sprites.flatMap((s) =>
      [".json", ".png", "@2x.json", "@2x.png"].map((ext) => ({
        url: s + ext,
        z: 0,
      })),
    ),
    ...(style.glyphs
      ? [...fonts].map((font) => ({
          url: style.glyphs
            .replace("{fontstack}", font)
            .replace("{range}", "0-255"),
          z: 0,
        }))
      : []),
    ...tilesAround(area.lat2, area.lon2, areaKm, zooms).map((t) => ({
      url: fillTemplate(tilejson.tiles[0], t),
      z: t.z,
    })),
  ];
}

// Newest frame of each live overlay (clouds, rainfall) over the Philippines, kept as a still.
function imageryRequests(overlays, area) {
  const ph = tilesAround(
    philippines.lat,
    philippines.lon,
    philippines.km,
    philippines.zooms,
  );
  const local = tilesAround(area.lat2, area.lon2, areaKm, areaZooms);
  return [
    ...[...ph, ...local].map((t) => ({
      url: fillTemplate(eoxTiles, t),
      z: t.z,
    })),
    ...overlays
      .filter((overlay) => overlay?.status !== "unavailable" && overlay?.data)
      .flatMap((overlay) => [
        ...(overlay.data.legend ? [{ url: overlay.data.legend, z: 0 }] : []),
        ...ph.map((t) => ({
          url: fillTemplate(
            overlay.data.tiles.replace("{time}", overlay.data.times.at(-1)),
            t,
          ),
          z: t.z,
        })),
      ]),
  ];
}

// Downloads in zoom order; once over budget, zoom 15 is dropped first. Network failure aborts the sync.
async function download(cache, requests, fetchImpl) {
  let bytes = 0;
  const queue = [...requests].sort((a, b) => a.z - b.z);
  async function worker() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      if (next.z >= 15 && bytes > budgetBytes) continue;
      const response = await fetchImpl(next.url, { mode: "cors" });
      if (!response.ok) continue; // e.g. no tile over open sea
      const body = await response.arrayBuffer();
      bytes += body.byteLength;
      await cache.put(
        next.url,
        new Response(body, {
          headers: {
            "Content-Type":
              response.headers.get("content-type") ??
              "application/octet-stream",
          },
        }),
      );
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return bytes;
}

export async function syncOffline(
  { location, release, assessment, facilityState, batangas = null, municipalityId = null },
  {
    fetchImpl = (...args) => fetch(...args),
    cacheStorage = globalThis.caches,
    store,
    now = () => Date.now(),
    estimate = () => navigator.storage?.estimate?.(),
    openArchive = (url, cache) =>
      new PMTiles(new RecordingSource(url, cache, fetchImpl)),
  },
) {
  const area = roundPoint(location.lat, location.lon);
  if (!area) throw new Error("No area to save");
  const fetchJson = async (url) => {
    const response = await fetchImpl(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`Request failed ${response.status}`);
    return response.json();
  };
  const [forecast, satellite, rainfall, warnings] = await Promise.all([
    fetchJson(`/api/live/forecast?lat=${area.lat2}&lon=${area.lon2}`),
    fetchJson("/api/live/satellite"),
    fetchJson(`/api/live/rainfall?lat=${area.lat2}&lon=${area.lon2}`),
    fetchJson("/api/live/warnings"),
  ]);
  // Never replace a good saved copy with a forecast that could not be checked.
  if (forecast.status === "unavailable")
    throw new Error("Forecast unavailable");

  const facilities = ["available", "empty"].includes(facilityState?.status)
    ? readSavedFacilities({ facilities: {
        lat: location.lat, lon: location.lon, items: facilityState.facilities,
        savedAt: facilityState.fetchedAt ?? new Date(now()).toISOString(),
      } }, location)
    : readSavedFacilities(await store.get?.(), location);

  const tilesCache = `${tileCachePrefix}${now()}`;
  let mapsSaved = false;
  try {
    const { quota = Infinity, usage = 0 } = (await estimate()) ?? {};
    if (quota - usage >= minFreeBytes) {
      const cache = await cacheStorage.open(tilesCache);
      await download(
        cache,
        [
          ...(await basemapRequests(fetchJson, area)),
          ...imageryRequests([satellite, rainfall], area),
        ],
        fetchImpl,
      );
      for (const product of [
        ...(release ? flatScenarios(release.hazards) : []).flatMap(
          (h) => h.products,
        ),
        ...(release ? [release.pilotBoundary.product] : []),
      ]) {
        const url = new URL(
          product.url,
          globalThis.location?.origin ?? "http://localhost",
        ).href;
        const archive = openArchive(url, cache);
        await archive.getTileJson(url);
        for (const t of tilesAround(
          area.lat2,
          area.lon2,
          areaKm,
          hazardZooms(product),
        ))
          await archive.getZxy(t.z, t.x, t.y);
      }
      mapsSaved = true;
    }
    const bundle = makeBundle({
      area,
      pin: location,
      placeName: placeNameOf(location.label),
      feeds: {
        forecast,
        // Offline shows the newest cloud image as a still, not a loop.
        satellite:
          satellite.status === "unavailable"
            ? satellite
            : {
                ...satellite,
                data: {
                  ...satellite.data,
                  times: satellite.data.times.slice(-1),
                },
              },
        rainfall,
        warnings,
      },
      batangas,
      municipalityId,
      release,
      assessment,
      facilities,
      tilesCache: mapsSaved ? tilesCache : null,
      mapsSaved,
      savedAt: new Date(now()).toISOString(),
    });
    await store.save(bundle);
    if (mapsSaved)
      for (const name of await cacheStorage.keys())
        if (name.startsWith(tileCachePrefix) && name !== tilesCache)
          await cacheStorage.delete(name);
    return bundle;
  } catch (error) {
    await cacheStorage.delete(tilesCache);
    throw error;
  } finally {
    if (!mapsSaved) await cacheStorage.delete(tilesCache);
  }
}

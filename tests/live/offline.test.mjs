import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundPoint, normalizeForecast, loadForecast } from '../../server/live/forecast.mjs';
import { createLive } from '../../server/live/index.mjs';
import { createApp } from '../../server/http/app.mjs';
import { createLogger } from '../../server/http/logging.mjs';
import { validateLiveEnvelope } from '../../shared/live-contract.mjs';
import { tilesAround, tileOf, rangeKey, parseRange } from '../../src/offline/tiles.js';
import { readBundle, makeBundle, placeNameOf, remainingForecastDays, todayWeather, bundleVersion } from '../../src/offline/bundle.js';
import { syncOffline } from '../../src/offline/sync.js';
import { readSavedFacilities } from '../../src/offline/facilities.js';

async function withServer(deps, run) {
  const server = createApp(deps); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { return await run(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

const now = Date.parse('2026-10-27T06:00:00Z');
const openMeteo = (days = 14) => ({
  timezone: 'Asia/Manila',
  daily: {
    time: Array.from({ length: days }, (_, i) => new Date(Date.UTC(2026, 9, 27 + i)).toISOString().slice(0, 10)),
    weather_code: Array(days).fill(63), temperature_2m_max: Array(days).fill(30.4), temperature_2m_min: Array(days).fill(23.1),
    precipitation_sum: Array(days).fill(4.2), precipitation_probability_max: [...Array(days - 1).fill(80), null], wind_speed_10m_max: Array(days).fill(15),
  },
});

test('roundPoint keeps ~1 km precision and rejects missing or invalid coordinates', () => {
  assert.deepEqual(roundPoint('13.94187', '121.16349'), { lat2: 13.94, lon2: 121.16 });
  for (const [lat, lon] of [[null, null], ['', '121'], ['91', '1'], ['x', '1'], [undefined, 3]]) assert.equal(roundPoint(lat, lon), null);
});

test('forecast normalizes 14 days, keeps nulls as unknown, and rejects malformed bodies', async () => {
  const forecast = normalizeForecast(openMeteo());
  assert.equal(forecast.days.length, 14);
  assert.deepEqual(forecast.days[0], { date: '2026-10-27', condition: 'Moderate rain', code: 63, tempMax: 30.4, tempMin: 23.1, rainMm: 4.2, rainChance: 80, windMax: 15 });
  assert.equal(forecast.days[13].rainChance, null);
  assert.throws(() => normalizeForecast({ daily: { time: ['2026-10-27'] } }));
  assert.throws(() => normalizeForecast({ ...openMeteo(), daily: { ...openMeteo().daily, time: ['bad', ...openMeteo().daily.time.slice(1)] } }));
  let url;
  const entry = await loadForecast(async u => { url = u; return JSON.stringify(openMeteo()); }, { lat2: 13.94, lon2: 121.16 }, now);
  assert.match(url, /latitude=13\.94&longitude=121\.16&.*forecast_days=14/);
  assert.equal(entry.issuedAt, new Date(now).toISOString());
});

test('forecast route and /api/weather alias return the envelope for the rounded area only', async () => {
  const requested = [];
  const live = createLive({ now: () => now, fetchImpl: async u => { requested.push(u); return { ok: true, text: async () => JSON.stringify(openMeteo()) }; } });
  await withServer({ store: {}, live }, async base => {
    const body = validateLiveEnvelope(await (await fetch(`${base}/api/live/forecast?lat=13.94187&lon=121.16349`)).json());
    assert.equal(body.status, 'ok'); assert.equal(body.data.days.length, 14); assert.deepEqual(body.data.area, { lat2: 13.94, lon2: 121.16 });
    const alias = await (await fetch(`${base}/api/weather?latitude=13.94&longitude=121.16`)).json();
    assert.equal(alias.feed, 'forecast');
    assert.equal((await fetch(`${base}/api/live/forecast?lat=&lon=121`)).status, 400);
  });
  assert.equal(requested.length, 1, 'same 1 km cell shares one cached provider call');
  assert.ok(requested.every(u => !u.includes('13.94187')));
});

test('logger records live feed outages with only the feed name', () => {
  const entries = [];
  createLogger(entry => entries.push(entry)).event('live_feed_unavailable', { feed: 'forecast', lat: 13.9 });
  assert.deepEqual(entries, [{ event: 'live_feed_unavailable', feed: 'forecast' }]);
});

test('tile math covers ~5 km around the point and range keys round-trip', () => {
  assert.deepEqual(tileOf(0, 0, 1), [1, 1]);
  const tiles = tilesAround(13.94, 121.16, 5, [10, 15]);
  const z15 = tiles.filter(t => t.z === 15);
  assert.ok(z15.length >= 64 && z15.length <= 121, `z15 tiles ${z15.length}`);
  assert.ok(tiles.filter(t => t.z === 10).length <= 4);
  assert.deepEqual(parseRange('bytes=16384-20479'), [16384, 20479]);
  assert.equal(parseRange('bytes=5-'), null);
  assert.equal(rangeKey('http://x/a.pmtiles', 0, 16383), 'http://x/a.pmtiles?adya-range=0-16383');
});

test('bundle keeps the exact pin but no address, and unknown bundles are rejected', () => {
  const bundle = makeBundle({ area: { lat2: 13.94, lon2: 121.16 }, pin: { lat: 13.94187, lon: 121.16349, label: 'Lipa City, Batangas, Calabarzon, Philippines' }, placeName: placeNameOf('Lipa City, Batangas, Calabarzon, Philippines'), feeds: {}, release: { releaseId: 'r' }, assessment: { releaseId: 'r', point: { latitude: 13.94187, longitude: 121.16349 }, hazards: [] }, savedAt: new Date(now).toISOString() });
  assert.equal(bundle.area.placeName, 'Lipa City');
  assert.deepEqual(bundle.pin, { lat: 13.94187, lon: 121.16349 });
  assert.doesNotMatch(JSON.stringify(bundle), /Calabarzon/);
  assert.deepEqual(bundle.assessment.point, { latitude: 13.94187, longitude: 121.16349 });
  assert.equal(placeNameOf('Pinned location, 13.94187, 121.16349'), 'Pinned location');
  assert.equal(placeNameOf('13.94187'), 'Saved area');
  assert.equal(readBundle(bundle), bundle);
  for (const bad of [null, { ...bundle, version: bundleVersion + 1 }, { ...bundle, savedAt: 'x' }, { ...bundle, area: { lat2: 'a' } }]) assert.equal(readBundle(bad), null);
});

const hourly = (hours = 96) => ({
  time: Array.from({ length: hours }, (_, i) => new Date(Date.UTC(2026, 9, 27, i)).toISOString().slice(0, 16)),
  temperature_2m: Array(hours).fill(26.4), precipitation: Array(hours).fill(0.4), precipitation_probability: Array(hours).fill(60), weather_code: Array(hours).fill(61), wind_speed_10m: Array(hours).fill(12),
});
const current = { time: '2026-10-27T14:15', temperature_2m: 27, apparent_temperature: 31, relative_humidity_2m: 84, precipitation: 0.2, weather_code: 3, wind_speed_10m: 11 };

test('forecast keeps current conditions and 72 hours, and a bad extra block never loses the daily forecast', () => {
  const forecast = normalizeForecast({ ...openMeteo(), current, hourly: hourly() });
  assert.deepEqual(forecast.current, { time: '2026-10-27T14:15', condition: 'Overcast', temp: 27, feelsLike: 31, humidity: 84, rainMm: 0.2, wind: 11 });
  assert.equal(forecast.hours.length, 72);
  assert.deepEqual(forecast.hours[1], { time: '2026-10-27T01:00', condition: 'Slight rain', temp: 26.4, rainMm: 0.4, rainChance: 60, wind: 12 });
  const broken = normalizeForecast({ ...openMeteo(), current: { time: 5 }, hourly: { ...hourly(), temperature_2m: [1] } });
  assert.equal(broken.current, null);
  assert.deepEqual(broken.hours, []);
  assert.equal(broken.days.length, 14);
  assert.equal(normalizeForecast(openMeteo()).hours.length, 0);
});

test("today's weather selects the Manila day and hides an out-of-date current reading", () => {
  const forecast = { data: { timezone: 'Asia/Manila', ...normalizeForecast({ ...openMeteo(), current, hourly: hourly() }) } };
  const today = todayWeather(forecast, now); // 14:00 in Manila
  assert.equal(today.day.date, '2026-10-27');
  assert.equal(today.current.time, '2026-10-27T14:15');
  assert.equal(today.hours.length, 24);
  assert.equal(today.currentHour, '14:00');
  const nextDay = todayWeather(forecast, Date.parse('2026-10-27T16:30:00Z')); // 00:30 on Oct 28 in Manila
  assert.equal(nextDay.current, null);
  assert.equal(nextDay.hours[0].time, '2026-10-28T00:00');
  assert.equal(nextDay.currentHour, '00:00');
  assert.deepEqual(todayWeather({ data: { days: [] } }, now).hours, []);
});

test('saved forecast hides past days and expires after the last day', () => {
  const forecast = { data: { timezone: 'Asia/Manila', ...normalizeForecast(openMeteo()) } };
  assert.equal(remainingForecastDays(forecast, now).length, 14);
  assert.equal(remainingForecastDays(forecast, Date.parse('2026-11-02T03:00:00Z')).length, 8);
  // 2026-11-09T16:30Z is already 2026-11-10 in Manila, after the 14th day.
  assert.equal(remainingForecastDays(forecast, Date.parse('2026-11-09T16:30:00Z')).length, 0);
});

// Fakes for syncOffline
function fakeCaches(existing = []) {
  const stores = new Map(existing.map(name => [name, new Map([['old', 'tile']])]));
  return {
    stores,
    open: async name => { if (!stores.has(name)) stores.set(name, new Map()); const map = stores.get(name); return { put: async (key, response) => map.set(String(key), response) }; },
    keys: async () => [...stores.keys()],
    delete: async name => stores.delete(name),
  };
}
const envelope = (feed, status = 'ok') => ({ feed, status, issuedAt: status === 'unavailable' ? null : new Date(now).toISOString(), data: status === 'unavailable' ? null : feed === 'satellite' ? { times: ['2026-10-27T05:20:00Z', '2026-10-27T05:30:00Z'], tiles: 'https://gibs.earthdata.nasa.gov/x/{time}/{z}/{y}/{x}.png' } : { days: [] } });
function fakeNetwork({ tileBytes = 10, forecastStatus = 'ok', failTile = false } = {}) {
  const fetched = [];
  const fetchImpl = async url => {
    fetched.push(url);
    const json = body => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    if (url.startsWith('/api/live/forecast')) return json(envelope('forecast', forecastStatus));
    if (url === '/api/live/satellite') return json(envelope('satellite'));
    if (url === '/api/live/warnings') return json({ feed: 'warnings', status: 'ok', issuedAt: new Date(now).toISOString(), data: { alerts: [], incomplete: 0 } });
    if (url.startsWith('/api/live/rainfall?')) return json({ feed: 'rainfall', status: 'ok', issuedAt: '2026-10-27T00:30:00Z', data: { times: ['2026-10-27T00:30:00Z'], tiles: 'https://gibs.earthdata.nasa.gov/imerg/{time}/{z}/{y}/{x}.png', legend: 'https://gibs.earthdata.nasa.gov/legends/GPM_Precipitation_Rate_H.svg', point: { area: { lat2: 13.94, lon2: 121.16 }, state: 'below', max: 0.1 } } });
    if (url === 'https://tiles.openfreemap.org/styles/liberty') return json({ sources: { openmaptiles: { url: 'https://tiles.openfreemap.org/planet' } }, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sprite: 'https://tiles.openfreemap.org/sprites/liberty', layers: [{ layout: { 'text-font': ['Noto Sans Regular'] } }] });
    if (url === 'https://tiles.openfreemap.org/planet') return json({ tiles: ['https://tiles.openfreemap.org/planet/v1/{z}/{x}/{y}.pbf'], maxzoom: 14 });
    if (failTile && url.includes('/13/')) throw new TypeError('Failed to fetch');
    return new Response(new Uint8Array(tileBytes));
  };
  return { fetched, fetchImpl };
}
const release = { releaseId: 'r', hazards: [{ scenarios: [{ products: [{ url: '/hazard-products/r/d/flood.pmtiles', minzoom: 8, maxzoom: 14 }] }] }], pilotBoundary: { product: { url: '/hazard-products/r/d/boundary.pmtiles', minzoom: 0, maxzoom: 9 } } };
const location = { lat: 13.94187, lon: 121.16349, label: 'Lipa City, Batangas' };

test('offline sync saves facilities with their exact pin and original retrieval time', async () => {
  const facilities = [{ id: 'node/42', name: 'Saved hospital', category: 'Hospital', badge: 'H', coordinates: [location.lon, location.lat], distanceKm: 0 }];
  const fetchedAt = '2026-10-27T05:00:00.000Z';
  const bundle = await syncOffline({ location, facilityState: { status: 'available', facilities, fetchedAt } }, {
    fetchImpl: fakeNetwork().fetchImpl, cacheStorage: fakeCaches(), store: { save: async () => {} }, now: () => now, estimate: async () => ({ quota: 0 }),
  });
  assert.deepEqual(bundle.facilities, { lat: location.lat, lon: location.lon, items: facilities, savedAt: fetchedAt });
});

test('offline facilities reject other pins, corrupt records and older bundles without facilities', () => {
  const saved = { lat: location.lat, lon: location.lon, savedAt: new Date(now).toISOString(), items: [] };
  assert.equal(readSavedFacilities({ facilities: saved }, location), saved);
  assert.equal(readSavedFacilities({}, location), null);
  assert.equal(readSavedFacilities({ facilities: saved }, { ...location, lat: location.lat + 0.001 }), null);
  assert.equal(readSavedFacilities({ facilities: { ...saved, savedAt: 'invalid' } }, location), null);
  assert.equal(readSavedFacilities({ facilities: { ...saved, items: [null] } }, location), null);
});

test('older offline copies drop shelters while retaining the other facilities', () => {
  const hospital = { id: 'node/1', name: 'Hospital', category: 'Hospital', badge: 'H', coordinates: [location.lon, location.lat], distanceKm: 0 };
  const saved = { lat: location.lat, lon: location.lon, savedAt: new Date(now).toISOString(), items: [hospital, { ...hospital, id: 'node/2', name: 'Shelter', category: 'Shelter', badge: 'E' }] };
  assert.deepEqual(readSavedFacilities({ facilities: saved }, location).items, [hospital]);
});

test('failed facility refresh keeps same-pin records and their date; a new pin cannot inherit them', async () => {
  const previous = { facilities: { lat: location.lat, lon: location.lon, items: [], savedAt: '2026-10-26T00:00:00.000Z' } };
  const deps = { fetchImpl: fakeNetwork().fetchImpl, cacheStorage: fakeCaches(), now: () => now, store: { get: async () => previous, save: async () => {} }, estimate: async () => ({ quota: 0 }) };
  const retained = await syncOffline({ location, facilityState: { status: 'error' } }, deps);
  assert.deepEqual(retained.facilities, previous.facilities);
  const moved = await syncOffline({ location: { ...location, lat: 14 }, facilityState: { status: 'error' } }, deps);
  assert.equal(moved.facilities, null);
  const empty = await syncOffline({ location, facilityState: { status: 'empty', facilities: [], fetchedAt: new Date(now).toISOString() } }, deps);
  assert.equal(empty.facilities.savedAt, new Date(now).toISOString());
});

test('sync saves a complete bundle, records hazard archives, and swaps tile caches only after success', async () => {
  const net = fakeNetwork(), cacheStorage = fakeCaches(['adya-tiles-1', 'workbox-precache']), saved = [], archives = [];
  const bundle = await syncOffline({ location, release, batangas: true, municipalityId: 'lipa-city', assessment: { releaseId: 'r', point: { latitude: 13.94187, longitude: 121.16349 } } }, {
    fetchImpl: net.fetchImpl, cacheStorage, now: () => now, store: { save: async b => saved.push(b) }, estimate: async () => ({ quota: 1e9, usage: 0 }),
    openArchive: url => ({ getTileJson: async () => archives.push([url, 'json']), getZxy: async z => archives.push([url, z]) }),
  });
  assert.equal(saved.length, 1); assert.equal(bundle.mapsSaved, true);
  assert.deepEqual([...cacheStorage.stores.keys()].sort(), [`adya-tiles-${now}`, 'workbox-precache']);
  assert.equal(bundle.area.batangas, true);
  assert.equal(bundle.area.municipalityId, 'lipa-city', 'offline Scout lists this town\'s hotlines');
  assert.deepEqual(bundle.feeds.satellite.data.times, ['2026-10-27T05:30:00Z'], 'offline keeps the newest cloud image only');
  assert.ok(net.fetched.some(u => u.includes('/fonts/Noto Sans Regular/0-255.pbf')));
  assert.ok(net.fetched.some(u => u.startsWith('https://tiles.maps.eox.at/') && u.includes('/g/15/')));
  assert.deepEqual([...new Set(archives.filter(([, z]) => z !== 'json').map(([u, z]) => `${u.split('/').pop()}:${z}`))].sort(),
    ['boundary.pmtiles:9', 'flood.pmtiles:10', 'flood.pmtiles:11', 'flood.pmtiles:12', 'flood.pmtiles:13', 'flood.pmtiles:14']);
  assert.ok(net.fetched.includes('/api/live/forecast?lat=13.94&lon=121.16'));
  assert.equal(bundle.feeds.rainfall.data.point.state, 'below');
  assert.equal(bundle.feeds.warnings.feed, 'warnings');
  assert.ok(net.fetched.includes('https://gibs.earthdata.nasa.gov/legends/GPM_Precipitation_Rate_H.svg'));
  assert.ok(net.fetched.some(u => u.startsWith('https://gibs.earthdata.nasa.gov/imerg/2026-10-27T00:30:00Z/6/')), 'newest rainfall frame saved for offline');
  assert.deepEqual(bundle.pin, { lat: 13.94187, lon: 121.16349 });
});

test('sync drops zoom 15 first when over the 30 MB budget', async () => {
  const net = fakeNetwork({ tileBytes: 2e6 });
  const bundle = await syncOffline({ location }, { fetchImpl: net.fetchImpl, cacheStorage: fakeCaches(), now: () => now, store: { save: async () => {} }, estimate: async () => ({ quota: 1e12, usage: 0 }) });
  assert.equal(bundle.mapsSaved, true);
  assert.ok(!net.fetched.some(u => /\/g\/15\//.test(u)), 'no zoom-15 tile once the budget is spent');
  assert.ok(net.fetched.some(u => /\/g\/14\//.test(u)));
});

test('failed sync keeps the previous copy; unavailable forecast never replaces it; low storage saves without maps', async () => {
  const previous = 'adya-tiles-1';
  let cacheStorage = fakeCaches([previous]), saved = 0;
  const store = { save: async () => saved++ };
  await assert.rejects(syncOffline({ location }, { fetchImpl: fakeNetwork({ failTile: true }).fetchImpl, cacheStorage, now: () => now, store, estimate: async () => ({ quota: 1e9, usage: 0 }) }));
  assert.deepEqual([...cacheStorage.stores.keys()], [previous]); assert.equal(saved, 0);
  await assert.rejects(syncOffline({ location }, { fetchImpl: fakeNetwork({ forecastStatus: 'unavailable' }).fetchImpl, cacheStorage, now: () => now, store, estimate: async () => ({ quota: 1e9, usage: 0 }) }));
  assert.equal(saved, 0);
  cacheStorage = fakeCaches([previous]);
  const bundle = await syncOffline({ location }, { fetchImpl: fakeNetwork().fetchImpl, cacheStorage, now: () => now, store, estimate: async () => ({ quota: 50e6, usage: 0 }) });
  assert.equal(bundle.mapsSaved, false); assert.equal(saved, 1);
  assert.deepEqual([...cacheStorage.stores.keys()], [previous], 'low storage keeps older maps');
});
test('bundles saved before scenario nesting (version 1) are discarded', () => {
  const bundle = makeBundle({ area: { lat2: 13.76, lon2: 121.06 }, placeName: 'Batangas City', feeds: {}, savedAt: '2026-10-28T00:00:00.000Z' });
  assert.equal(bundleVersion, 2);
  assert.equal(readBundle({ ...bundle, version: 1 }), null);
});

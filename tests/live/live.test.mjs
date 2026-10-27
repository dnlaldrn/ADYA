import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDomainTimes, loadSatellite, satelliteFeed, satelliteFreshness } from '../../server/live/satellite.mjs';
import { createLiveCache, fetchText } from '../../server/live/cache.mjs';
import { liveEnvelope, validateLiveEnvelope } from '../../shared/live-contract.mjs';
import { createLive } from '../../server/live/index.mjs';
import { createApp } from '../../server/http/app.mjs';

async function withServer(deps, run) {
  const server = createApp(deps); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { return await run(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

// Shape recorded from GIBS on 2026-10-27, including the real 14:40 gap.
const domains = `<Domains><DimensionDomain><ows:Identifier>time</ows:Identifier><Domain>2026-10-27T13:00:00Z/2026-10-27T14:30:00Z/PT10M,2026-10-27T14:50:00Z/2026-10-27T15:00:00Z/PT10M</Domain><Size>2</Size></DimensionDomain></Domains>`;
const now = Date.parse('2026-10-27T15:25:00Z');

test('GIBS domain ranges expand to real frames and keep gaps', () => {
  const times = parseDomainTimes(domains);
  assert.equal(times.length, 12);
  assert.ok(!times.includes('2026-10-27T14:40:00Z'));
  assert.equal(times.at(-1), '2026-10-27T15:00:00Z');
  assert.deepEqual(parseDomainTimes('<Domain>2026-10-27T15:00:00Z</Domain>'), ['2026-10-27T15:00:00Z']);
  for (const bad of ['<x/>', '<Domain>nonsense</Domain>', '<Domain>2026-10-27T15:00:00Z/2026-10-27T14:00:00Z/PT10M</Domain>'])
    assert.throws(() => parseDomainTimes(bad));
});

test('satellite load keeps the newest 12 frames and a {time} tile template', async () => {
  let requested;
  const entry = await loadSatellite(async url => { requested = url; return domains; }, now);
  assert.match(requested, /Himawari_AHI_Band13_Clean_Infrared\/default\/GoogleMapsCompatible_Level6\/all\/2026-10-27T11:25:00Z--2026-10-27T15:25:00Z\.xml$/);
  assert.equal(entry.data.times.length, 12);
  assert.equal(entry.issuedAt, '2026-10-27T15:00:00Z');
  assert.match(entry.data.tiles, /\{time\}.*\{z\}\/\{y\}\/\{x\}\.png$/);
});

test('envelope status follows data age, and unavailable never carries data', () => {
  const entry = { issuedAt: '2026-10-27T15:00:00Z', fetchedAt: '2026-10-27T15:20:00Z', data: { times: [] } };
  const at = minutes => liveEnvelope(satelliteFeed, entry, satelliteFreshness, Date.parse(entry.issuedAt) + minutes * 60e3);
  assert.equal(at(30).status, 'ok');
  assert.equal(at(90).status, 'stale');
  const gone = at(200);
  assert.equal(gone.status, 'unavailable');
  assert.equal(gone.data, null);
  assert.equal(liveEnvelope(satelliteFeed, null, satelliteFreshness, now).status, 'unavailable');
  assert.throws(() => validateLiveEnvelope({ ...at(30), status: 'unavailable' }));
  assert.throws(() => validateLiveEnvelope({ ...at(30), source: { ...satelliteFeed.source, url: 'http://x' } }));
});

test('cache shares one in-flight request, refreshes after cadence, and keeps last good value', async () => {
  let clock = 0, calls = 0, fail = false;
  const errors = [];
  const get = createLiveCache({ now: () => clock, onError: key => errors.push(key) });
  const load = async () => { calls++; if (fail) throw new Error('down'); return { issuedAt: 'x', data: { n: calls } }; };
  const [a, b] = await Promise.all([get('k', 1000, load), get('k', 1000, load)]);
  assert.equal(calls, 1); assert.equal(a, b);
  clock = 500; await get('k', 1000, load); assert.equal(calls, 1);
  clock = 1500; fail = true;
  assert.equal((await get('k', 1000, load)).data.n, 1);
  assert.deepEqual(errors, ['k']);
  assert.equal(await get('other', 1000, load), null);
});

test('fetchText retries once, then fails', async () => {
  let calls = 0;
  const flaky = async () => (++calls === 1 ? { ok: false, status: 503 } : { ok: true, text: async () => 'fine' });
  assert.equal(await fetchText('https://x', { fetchImpl: flaky }), 'fine');
  calls = 0;
  await assert.rejects(fetchText('https://x', { fetchImpl: async () => { calls++; throw new Error('down'); } }));
  assert.equal(calls, 2);
});

test('GET /api/live/satellite returns a valid envelope, and unavailable when GIBS is down', async () => {
  const up = createLive({ now: () => now, fetchImpl: async () => ({ ok: true, text: async () => domains }) });
  await withServer({ store: {}, live: up }, async base => {
    const response = await fetch(`${base}/api/live/satellite`);
    assert.equal(response.status, 200);
    const body = validateLiveEnvelope(await response.json());
    assert.equal(body.status, 'ok'); assert.equal(body.data.times.length, 12);
  });
  const events = [];
  const down = createLive({ now: () => now, fetchImpl: async () => { throw new Error('offline'); }, logger: { event: (name, fields) => events.push([name, fields]) } });
  await withServer({ store: {}, live: down }, async base => {
    const body = await (await fetch(`${base}/api/live/satellite`)).json();
    assert.equal(body.status, 'unavailable'); assert.equal(body.data, null);
  });
  assert.deepEqual(events, [['live_feed_unavailable', { feed: 'satellite' }]]);
});

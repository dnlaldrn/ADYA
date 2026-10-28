import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFeed, parseCap, activeAlerts, createWarningsLoader, feedUrl } from '../../server/live/warnings.mjs';
import { createLive } from '../../server/live/index.mjs';
import { createApp } from '../../server/http/app.mjs';
import { validateLiveEnvelope } from '../../shared/live-contract.mjs';
import { matchAlerts, pointInRing, batangasCode } from '../../shared/warnings-match.mjs';

const fixture = name => readFileSync(new URL(`./fixtures/pagasa/${name}`, import.meta.url), 'utf8');
async function withServer(deps, run) {
  const server = createApp(deps); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { return await run(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('feed entries resolve to PAGASA-host CAP paths only, including entries linked by raw IP', () => {
  const entries = parseFeed(fixture('feed.xml'));
  assert.equal(entries.length, 51);
  assert.ok(entries.every(e => e.url.startsWith('https://publicalert.pagasa.dost.gov.ph/output/')));
  assert.ok(entries.some(e => e.url.endsWith('/gfa/052284af-b5f8-409a-9f3d-aef22b241285.cap')), 'IP-linked entry kept, fetched from PAGASA host');
  const hostile = '<feed><entry><id>x</id><link type="application/cap+xml" href="https://evil.example/output/gfa/052284af-b5f8-409a-9f3d-aef22b241285.cap"/></entry><entry><id>y</id><link type="application/cap+xml" href="https://publicalert.pagasa.dost.gov.ph/../../etc/passwd"/></entry></feed>';
  assert.deepEqual(parseFeed(hostile).map(e => e.url), ['https://publicalert.pagasa.dost.gov.ph/output/gfa/052284af-b5f8-409a-9f3d-aef22b241285.cap']);
  assert.throws(() => parseFeed('<html>error</html>'));
});

test('real PAGASA CAP samples parse into signal, areas, supersession and readable text', () => {
  const signal = parseCap(fixture('wcp-signal1.cap'));
  assert.equal(signal.event, 'Tropical Cyclone Warning'); assert.equal(signal.signal, 1);
  assert.deepEqual(signal.areas, [{ description: 'Batanes', codes: ['020900000'], polygons: [] }]);
  assert.equal(signal.expires, '2026-10-24T08:50:27.000Z');
  const flood = parseCap(fixture('gfa-final.cap'));
  assert.equal(flood.responseType, 'AllClear'); assert.deepEqual(flood.references, ['3c0fc291-74a3-414b-8ffc-61e3bc7e18fa']);
  assert.equal(flood.areas[0].codes[0], '082600000'); assert.equal(flood.areas[0].polygons[0].length, 15);
  assert.doesNotMatch(flood.description, /\*\*|\r|&#x/);
  const par = parseCap(fixture('acp-par.cap'));
  assert.equal(par.areas[0].description, 'Philippine Area of Responsibility'); assert.equal(par.signal, null);
  assert.throws(() => parseCap('<alert><identifier>x</identifier></alert>'));
});

const message = (id, extra = {}) => ({ identifier: id, sent: '2026-10-27T00:00:00.000Z', status: 'Actual', msgType: 'Alert', references: [], expires: '2026-10-28T00:00:00.000Z', severity: 'Minor', signal: null, areas: [], ...extra });
const now = Date.parse('2026-10-27T12:00:00Z');

test('active alerts drop cancelled, superseded, expired and non-Actual messages, and mark all-clears as ended', () => {
  const alerts = activeAlerts([
    message('old'), message('new', { msgType: 'Update', references: ['old'], sent: '2026-10-27T06:00:00.000Z' }),
    message('cancelled', { msgType: 'Cancel' }), message('expired', { expires: '2026-10-27T11:59:59.000Z' }),
    message('exercise', { status: 'Exercise' }), message('final', { responseType: 'AllClear', urgency: 'Past' }),
    message('signal3', { signal: 3, severity: 'Severe' }), message('signal1', { signal: 1 }),
  ], now);
  assert.deepEqual(alerts.map(a => [a.identifier, a.ended]), [['signal3', false], ['signal1', false], ['new', false], ['final', true]]);
});

function feedOf(ids) {
  return `<feed>${ids.map(id => `<entry><id>urn:uuid:${id}</id><link type="application/cap+xml" href="https://publicalert.pagasa.dost.gov.ph/output/wcp/${id}.cap"/></entry>`).join('')}</feed>`;
}
const uuid = n => `00000000-0000-0000-0000-00000000000${n}`;
const capFor = (id, expires = '2026-10-28T00:00:00+08:00') => fixture('wcp-signal1.cap').replace(/<identifier>[^<]*/, `<identifier>${id}`).replace(/<expires>[^<]*/, `<expires>${expires}`);

test('loader keeps alerts that drop off the feed window until they expire, and counts unreadable ones', async () => {
  let ids = [uuid(1), uuid(2)], clock = now, fetched = [];
  const files = { [uuid(1)]: capFor(uuid(1)), [uuid(2)]: 'not cap' };
  const load = createWarningsLoader();
  const fetchText = async url => { fetched.push(url); return url === feedUrl ? feedOf(ids) : files[url.match(/wcp\/(.*)\.cap/)[1]]; };
  let result = await load(fetchText, clock);
  assert.deepEqual(result.data.alerts.map(a => a.identifier), [uuid(1)]); assert.equal(result.data.incomplete, 1);
  assert.equal(result.data.alerts[0].url, `https://publicalert.pagasa.dost.gov.ph/output/wcp/${uuid(1)}.cap`);
  ids = [uuid(3)]; files[uuid(3)] = capFor(uuid(3)); fetched = [];
  result = await load(fetchText, clock);
  assert.deepEqual(result.data.alerts.map(a => a.identifier).sort(), [uuid(1), uuid(3)], 'still valid alert kept after leaving the feed');
  assert.ok(!fetched.some(u => u.includes(uuid(1))), 'already-seen messages are not refetched');
  result = await load(fetchText, Date.parse('2026-10-28T00:00:01+08:00'));
  assert.deepEqual(result.data.alerts, []);
});

test('warnings status follows the last successful check: ok, then stale, then could-not-be-checked', async () => {
  let clock = now, down = false;
  const live = createLive({ now: () => clock, fetchImpl: async url => { if (down) throw new TypeError('offline'); return new Response(url === feedUrl ? feedOf([uuid(1)]) : capFor(uuid(1))); } });
  assert.equal((await live.warnings()).status, 'ok');
  down = true; clock += 20 * 60e3;
  assert.equal((await live.warnings()).status, 'stale');
  clock += 45 * 60e3;
  const gone = validateLiveEnvelope(await live.warnings());
  assert.equal(gone.status, 'unavailable'); assert.equal(gone.data, null);
});

test('GET /api/live/warnings returns a valid official-warning envelope', async () => {
  const live = createLive({ now: () => now, fetchImpl: async url => new Response(url === feedUrl ? feedOf([uuid(1)]) : capFor(uuid(1))) });
  await withServer({ store: {}, live }, async base => {
    const body = validateLiveEnvelope(await (await fetch(`${base}/api/live/warnings`)).json());
    assert.equal(body.kind, 'official-warning'); assert.equal(body.source.license, 'CC BY 4.0');
    assert.equal(body.data.alerts[0].signal, 1);
  });
});

test('Batangas pilot matching: shapes, Batangas code, unconfirmed province, everything else elsewhere', () => {
  const square = [[13.5, 120.8], [13.5, 121.5], [14.2, 121.5], [14.2, 120.8], [13.5, 120.8]];
  assert.equal(pointInRing(13.94, 121.16, square), true); assert.equal(pointInRing(15, 121.16, square), false);
  const shape = { identifier: 'shape', areas: [{ codes: ['043400000'], polygons: [square] }] };
  const signal = { identifier: 'signal', areas: [{ codes: [batangasCode], polygons: [] }] };
  const batanes = { identifier: 'batanes', areas: [{ codes: ['020900000'], polygons: [] }] };
  const ids = groups => Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.map(a => a.identifier)]));
  const area = { lat2: 13.94, lon2: 121.16 };
  assert.deepEqual(ids(matchAlerts([shape, signal, batanes], { area, batangas: true })), { yours: ['shape', 'signal'], check: [], elsewhere: ['batanes'] });
  assert.deepEqual(ids(matchAlerts([shape, signal, batanes], { area, batangas: null })), { yours: ['shape'], check: ['signal'], elsewhere: ['batanes'] });
  assert.deepEqual(ids(matchAlerts([shape, signal, batanes], { area, batangas: false })), { yours: ['shape'], check: [], elsewhere: ['signal', 'batanes'] });
  assert.deepEqual(ids(matchAlerts([signal], { area: null, batangas: null })), { yours: [], check: [], elsewhere: ['signal'] });
  const par = parseCap(fixture('acp-par.cap'));
  assert.deepEqual(ids(matchAlerts([par], { area, batangas: false })).yours, [par.identifier], 'PAR alert covers Batangas');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLiveContext, loadScoutFeeds, answerDirectly, finishModelAnswer, chatWeather } from '../../server/live/scout-context.mjs';
import { localDate } from '../../shared/forecast-day.mjs';
import { createApp } from '../../server/http/app.mjs';

async function withServer(deps, run) {
  const server = createApp(deps); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { return await run(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

const now = Date.parse('2026-10-28T06:00:00Z');
const area = { lat2: 13.94, lon2: 121.16 };
const envelope = (feed, data, status = 'ok', issuedAt = '2026-10-28T05:50:00Z') => ({ feed, status, issuedAt: status === 'unavailable' ? null : issuedAt, data: status === 'unavailable' ? null : data });
const signal = { identifier: 's', sent: '2026-10-28T03:00:00Z', expires: '2026-10-28T12:00:00Z', ended: false, signal: 2, event: 'Tropical Cyclone Warning', areas: [{ description: 'Batangas', codes: ['041000000'], polygons: [] }] };
const live = ({ warnings = 'ok', alerts = [signal], forecast = 'ok', rainfall = 'ok', point = { state: 'rain', min: 2.5119, max: 2.6607 } } = {}) => ({
  warnings: async () => envelope('warnings', { alerts, incomplete: 0 }, warnings),
  forecast: async () => envelope('forecast', { days: [{ date: '2026-10-27', condition: 'Clear sky', tempMin: 22, tempMax: 31, rainMm: 0, rainChance: 0, windMax: 9 }, { date: '2026-10-28', condition: 'Moderate rain', tempMin: 23, tempMax: 30, rainMm: 4.2, rainChance: 80, windMax: 15 }] }, forecast, '2026-10-28T05:00:00Z'),
  rainfall: async () => envelope('rainfall', { times: ['2026-10-28T00:30:00Z'], point }, rainfall),
  satellite: async () => envelope('satellite', { times: ['2026-10-28T05:40:00Z'] }),
});

test('live context cites source and time for every feed and matches warnings by the pilot rule', async () => {
  const context = await buildLiveContext(live(), { area, batangas: true }, now);
  assert.match(context, /Official warnings \(PAGASA-DOST public alerts feed, last checked Oct 28,? 1:50/);
  assert.match(context, /For the user's area: Signal No\. 2 Tropical Cyclone Warning for Batangas/);
  assert.match(context, /Observed rainfall \(NASA IMERG satellite estimate, 30-minute average from Oct 28,? 8:30.*2\.5119–2\.6607 mm\/h/);
  assert.match(context, /Forecast \(Open-Meteo weather models, retrieved Oct 28,? 1:00/);
  assert.match(context, /Today \(2026-10-28\): Moderate rain, 23–30°C, rain 4 mm \(80% chance\)/);
  assert.doesNotMatch(context, /2026-10-27/, 'past forecast days are left out');
  assert.match(context, /Satellite clouds .* do not describe the clouds/);
});

test('missing or unmatched warnings are never phrased as safety', async () => {
  const outside = await buildLiveContext(live(), { area, batangas: false }, now);
  assert.match(outside, /No PAGASA public alert lists the user's area\. This does NOT mean there is no hazard/);
  assert.match(outside, /1 other active alert\(s\) elsewhere/);
  const unsure = await buildLiveContext(live(), { area, batangas: null }, now);
  assert.match(unsure, /name Batangas, but the user's province could not be confirmed/);
  const down = await buildLiveContext(live({ warnings: 'unavailable' }), { area }, now);
  assert.match(down, /UNAVAILABLE: PAGASA warnings could not be checked.*follow PAGASA and local officials/);
  const ended = await buildLiveContext(live({ alerts: [{ ...signal, ended: true }] }), { area, batangas: true }, now);
  assert.match(ended, /No PAGASA public alert lists the user's area/);
  for (const text of [outside, unsure, down, ended]) assert.doesNotMatch(text, /\bsafe\b|no warnings/i);
});

test('stale and unavailable feeds are labeled, and a failing feed does not break the rest', async () => {
  const context = await buildLiveContext(live({ forecast: 'stale', rainfall: 'unavailable' }), { area, batangas: true }, now);
  assert.match(context, /Forecast .*STALE/);
  assert.match(context, /Observed rainfall .*UNAVAILABLE: Satellite rainfall could not be checked/);
  const broken = { ...live(), forecast: async () => { throw new Error('boom'); } };
  assert.match(await buildLiveContext(broken, { area }, now), /Forecast .*UNAVAILABLE/);
  const nodata = await buildLiveContext(live({ point: { state: 'nodata' } }), { area }, now);
  assert.match(nodata, /no satellite estimate exists for the user's area/);
  const noLocation = await buildLiveContext(live(), { area: null }, now);
  assert.match(noLocation, /location is unknown, so none can be matched/);
  assert.match(noLocation, /Forecast and rainfall: the user has not selected a location/);
});

test('chat sends Scout rules, the rounded area and the live context; model failure is a 502', async () => {
  let sent;
  const askModel = async messages => { sent = messages; return 'Moderate rain is expected tomorrow.'; };
  let placeAsked;
  const placeName = async (lat, lon) => { placeAsked = [lat, lon]; return 'Lipa, Batangas'; };
  await withServer({ store: {}, live: live(), askModel, placeName }, async base => {
    const response = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Will it rain tomorrow?', latitude: 13.94187, longitude: 121.16349, batangas: true, sessionId: 't1' }) });
    assert.equal(response.status, 200);
    assert.match((await response.json()).response, /^Moderate rain is expected tomorrow\.\n\nSource: Open-Meteo forecast, retrieved Oct 28,? 1:00/);
  });
  const system = sent[0].content;
  assert.match(system, /name its source and time/);
  assert.match(system, /Never say a place is safe/);
  assert.doesNotMatch(system, /NEVER tell the user to check other sources/);
  assert.match(system, /around 13\.94, 121\.16 \(about 1 km\), Lipa, Batangas/);
  assert.deepEqual(placeAsked, [13.94, 121.16], 'reverse geocoding gets the rounded area');
  assert.doesNotMatch(system, /13\.94187|121\.16349/, 'exact coordinates never reach the prompt');
  assert.match(system, /For the user's area: Signal No\. 2/);
  assert.deepEqual(sent[1], { role: 'user', content: 'Will it rain tomorrow?' });
  await withServer({ store: {}, live: live(), placeName: async () => null, askModel: async () => { throw new Error('ollama down'); } }, async base => {
    const response = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Will it rain tomorrow?' }) });
    assert.equal(response.status, 502);
  });
});

test('API errors are classified again instead of all becoming AI-model 502s', async () => {
  await withServer({ store: { getCurrentRelease: async () => null } }, async base => {
    assert.equal((await fetch(`${base}/api/hazard-releases/current`)).status, 503);
    assert.equal((await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'x' })).status, 400);
  });
});

test('health answers JSON so the app can tell a real connection from Wi-Fi without internet', async () => {
  await withServer({ store: {} }, async base => {
    const response = await fetch(`${base}/api/health`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { ok: true });
  });
});

test('warning and safety questions are answered by code, never by the model', async () => {
  let modelCalls = 0;
  const askModel = async () => { modelCalls++; return 'There are no official warnings and it is safe.'; };
  const ask = async (liveData, body) => withServer({ store: {}, live: liveData, askModel, placeName: async () => null }, async base =>
    (await (await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ latitude: 13.94187, longitude: 121.16349, ...body }) })).json()).response);
  assert.match(await ask(live(), { message: 'Is there a typhoon signal here?', batangas: true }), /^PAGASA has Signal No\. 2 Tropical Cyclone Warning for Batangas until .* in effect for your area \(PAGASA, checked/);
  assert.equal(await ask(live({ warnings: 'unavailable' }), { message: 'Any warnings for us?' }), "I couldn't check PAGASA warnings right now, so I can't tell you whether any are in effect. Follow PAGASA and local radio.");
  assert.match(await ask(live(), { message: 'Is it safe to go out today?', batangas: true }), /^I can't tell you whether it's safe\. Follow your barangay or LGU, and PAGASA\. PAGASA has Signal No\. 2/);
  assert.match(await ask(live(), { message: 'May babala ba?', batangas: false, language: 'fil' }), /^Walang pampublikong alerto ng PAGASA na naglilista ng iyong lugar ngayon/);
  assert.equal(modelCalls, 0);
});

test('model answers get code-written sources, and a "safe"/"no warnings" claim is replaced', async () => {
  const feeds = await loadScoutFeeds(live({ forecast: 'stale' }), { area, batangas: false }, now);
  assert.match(finishModelAnswer('Light rain likely.', 'Will it rain tomorrow?', feeds), /Source: Open-Meteo forecast, retrieved .* \(may be out of date\)\.$/);
  assert.match(finishModelAnswer('About 2.5 mm/h.', 'Is it raining right now?', feeds), /NASA IMERG satellite estimate for the 30 minutes from .*about 5–6 hours ago/);
  assert.equal(finishModelAnswer('Scout here!', 'Who are you?', feeds), 'Scout here!');
  assert.match(finishModelAnswer('There are no official warnings, enjoy!', 'Will it rain tomorrow?', feeds), /^No PAGASA public alert lists your area right now/);
  assert.match(finishModelAnswer('It is safe to go out.', 'Can I go out?', feeds), /^No PAGASA public alert lists your area/);
  const down = await loadScoutFeeds(live({ forecast: 'unavailable' }), { area }, now);
  assert.match(finishModelAnswer("I couldn't check the forecast.", 'forecast?', down), /Source: Open-Meteo forecast \(could not be checked\)\./);
  assert.equal(answerDirectly('Will it rain tomorrow?', feeds), null);
  assert.match(answerDirectly('Typhoon?', await loadScoutFeeds(live(), { area: null }, now)), /^There is 1 active PAGASA alert in the Philippines .* I don't know your location/);
});

test('chatWeather picks the asked forecast day for the duck', async () => {
  const feeds = await loadScoutFeeds(live(), { area, batangas: true }, now);
  feeds.forecast.data.days.push({ date: '2026-10-30', condition: 'Heavy rain', code: 65 });
  feeds.forecast.data.days[1].code = 63;
  assert.deepEqual(chatWeather('rain on Friday?', feeds, 'en', now), { date: '2026-10-30', label: 'Friday', group: 'heavyRain' });
  assert.deepEqual(chatWeather('will it rain?', feeds, 'en', now), { date: '2026-10-28', label: 'Today', group: 'heavyRain' });
  assert.equal(chatWeather('uulan ba sa Biyernes?', feeds, 'fil', now).label, 'Biyernes');
  assert.equal(chatWeather('what is a lahar?', feeds, 'en', now), undefined);
  assert.equal(chatWeather('rain on 2026-12-25?', feeds, 'en', now), undefined);
  const down = await loadScoutFeeds(live({ forecast: 'unavailable' }), { area, batangas: true }, now);
  assert.equal(chatWeather('will it rain?', down, 'en', now), undefined);
});

test('/api/chat returns the weather day only with model forecast answers', async () => {
  const today = localDate(Date.now());
  const liveToday = { ...live(), forecast: async () => envelope('forecast', { days: [{ date: today, condition: 'Thunderstorm', code: 95 }] }) };
  const ask = body => withServer({ store: {}, live: liveToday, askModel: async () => 'Storms likely.', placeName: async () => null }, async base =>
    (await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ latitude: 13.94187, longitude: 121.16349, batangas: true, ...body }) })).json());
  assert.deepEqual((await ask({ message: 'Will it rain today?' })).weather, { date: today, label: 'Today', group: 'thunderstorm' });
  assert.equal('weather' in (await ask({ message: 'What is a lahar?' })), false);
  assert.equal('weather' in (await ask({ message: 'Is there a typhoon signal here?' })), false, 'direct warnings answers carry no weather');
});

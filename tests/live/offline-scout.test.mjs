import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offlineForecastReply } from '../../src/resident/offlineScout.js';

const now = Date.parse('2026-10-28T06:00:00Z');
const day = (date, condition, code, extra = {}) => ({ date, condition, code, tempMin: 24, tempMax: 31, rainMm: 12, rainChance: 80, windMax: 20, ...extra });
const forecast = (days, issuedAt = '2026-10-28T01:00:00Z') => ({ feed: 'forecast', status: 'ok', issuedAt, data: { timezone: 'Asia/Manila', days } });
const bundleWith = days => ({ area: { placeName: 'Lipa' }, feeds: { forecast: forecast(days) } });
const bundle = bundleWith([day('2026-10-28', 'Clear sky', 0), day('2026-10-29', 'Light drizzle', 51), day('2026-10-30', 'Heavy rain', 65)]);
const reply = (message, b = bundle, language = 'en') => offlineForecastReply(message, b, now, language);

test('no saved forecast', () => {
  assert.deepEqual(reply('will it rain?', null), { text: 'I have no saved forecast. Connect once to save this area for offline use.' });
  assert.equal(reply('will it rain?', { area: { placeName: 'Lipa' }, feeds: {} }).text, 'I have no saved forecast. Connect once to save this area for offline use.');
});

test('a non-weather question gets the honest fallback', () => {
  const r = reply('what is a lahar?');
  assert.match(r.text, /^Offline I can only answer from the saved forecast\. Ask about today, tomorrow or a day this week\.$/);
  assert.equal(r.weather, undefined);
});

test('an expired forecast reuses the ForecastPanel wording', () => {
  assert.deepEqual(reply('will it rain?', bundleWith([day('2026-10-26', 'Clear sky', 0), day('2026-10-27', 'Clear sky', 0)])), { text: 'Forecast expired. Connect to get a new one.' });
});

test('a day outside the saved range names the range', () => {
  assert.deepEqual(reply('rain on 2026-12-25?'), { text: 'My saved forecast covers Oct 28 – Oct 30. Ask about a day in that range.' });
});

test('a saved day is answered with source, time, place and the warning caveat', () => {
  const r = reply('rain on Friday?');
  assert.ok(r.text.startsWith('Friday (Oct 30): Heavy rain, 24–31 °C, 80% chance of rain, about 12 mm.'), r.text);
  assert.match(r.text, /Saved forecast for Lipa, retrieved Oct 28, 9:00 AM — may be out of date\./);
  assert.ok(r.text.endsWith('A forecast, not an official warning.'));
  assert.deepEqual(r.weather, { date: '2026-10-30', label: 'Friday', group: 'heavyRain' });
  assert.equal(reply('will it rain?').weather.date, '2026-10-28', 'no day means today');
  assert.match(reply('will it rain?').text, /^Today \(Oct 28\): Clear sky/);
});

test('missing numbers are left out, not shown as dashes', () => {
  const r = reply('will it rain?', bundleWith([day('2026-10-28', 'Overcast', 3, { rainChance: null, rainMm: null, tempMin: null })]));
  assert.ok(r.text.startsWith('Today (Oct 28): Overcast.'), r.text);
  assert.doesNotMatch(r.text, /chance of rain|–|°C|mm/);
});

test('legacy bundle: days without a code still answer, duck stays plain', () => {
  const legacy = bundleWith([{ date: '2026-10-28', condition: 'Moderate rain', tempMin: 23, tempMax: 30, rainMm: 4, rainChance: 80, windMax: 15 }]);
  const r = reply('uulan ba?', legacy);
  assert.match(r.text, /^Today \(Oct 28\): Moderate rain/);
  assert.equal(r.weather.group, null);
});

test('Filipino wording', () => {
  assert.equal(reply('uulan ba?', null, 'fil').text, 'Wala akong naka-save na forecast. Kumonekta minsan para ma-save ang lugar na ito.');
  const r = reply('uulan ba sa Biyernes?', bundle, 'fil');
  assert.ok(r.text.startsWith('Biyernes (Okt 30): Heavy rain, 24–31 °C, 80% tsansa ng ulan, mga 12 mm.'), r.text);
  assert.match(r.text, /Naka-save na forecast para sa Lipa, nakuha Okt 28, 9:00 AM — maaaring luma na\. Forecast ito, hindi opisyal na babala\.$/);
  assert.equal(r.weather.label, 'Biyernes');
});

test('never claims safety', () => {
  for (const message of ['is it safe tomorrow?', 'ligtas ba bukas?', 'will it rain?', 'rain on 2026-12-25'])
    for (const language of ['en', 'fil'])
      assert.doesNotMatch(reply(message, bundle, language).text, /\bsafe\b|no warnings|ligtas/i);
});

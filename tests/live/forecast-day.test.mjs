import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duckWeather } from '../../server/live/forecast.mjs';
import { weatherForDay, askedDay, weatherQuestion, localDate } from '../../shared/forecast-day.mjs';

const now = Date.parse('2026-10-28T06:00:00Z');
const env = { feed: 'forecast', status: 'ok', issuedAt: '2026-10-28T05:50:00Z', data: { timezone: 'Asia/Manila', days: [
  { date: '2026-10-28', condition: 'Clear sky', code: 0 },
  { date: '2026-10-29', condition: 'Light drizzle', code: 51 },
  { date: '2026-10-30', condition: 'Heavy rain', code: 65 },
] } };

test('duckWeather groups every code', () => {
  for (const c of [0, 1, 2, 3, 45, 48]) assert.equal(duckWeather(c), 'clear');
  for (const c of [51, 53, 55, 61, 80]) assert.equal(duckWeather(c), 'drizzle');
  for (const c of [63, 65, 81, 82]) assert.equal(duckWeather(c), 'heavyRain');
  for (const c of [95, 96, 99]) assert.equal(duckWeather(c), 'thunderstorm');
  for (const c of [7, undefined, null]) assert.equal(duckWeather(c), null);
});

test('weatherForDay labels and groups a forecast day', () => {
  assert.deepEqual(weatherForDay(env, '2026-10-28', now, 'en'), { date: '2026-10-28', label: 'Today', group: 'clear' });
  assert.deepEqual(weatherForDay(env, '2026-10-29', now, 'en'), { date: '2026-10-29', label: 'Tomorrow', group: 'drizzle' });
  assert.equal(weatherForDay(env, '2026-10-29', now, 'fil').label, 'Bukas');
  assert.equal(weatherForDay(env, '2026-10-30', now, 'en').label, 'Friday');
  assert.equal(weatherForDay(env, '2026-10-30', now, 'fil').label, 'Biyernes');
  assert.equal(weatherForDay(env, '2026-11-20', now, 'en'), null);
  assert.equal(weatherForDay(env, undefined, now, 'en'), null);
  assert.equal(weatherForDay({ status: 'unavailable', data: null }, '2026-10-28', now, 'en'), null);
  assert.equal(weatherForDay(null, '2026-10-28', now, 'en'), null);
});

// 2026-10-28 is a Wednesday.
const asked = [
  ['will it rain today?', '2026-10-28'], ['uulan ba ngayon?', '2026-10-28'],
  ['tomorrow?', '2026-10-29'], ['uulan ba bukas', '2026-10-29'],
  ['rain on Friday', '2026-10-30'], ['ulan sa Biyernes', '2026-10-30'],
  ['Wednesday weather', '2026-10-28'],
  ['Tuesday?', '2026-11-03'],
  ['ulan ba sa Linggo?', '2026-11-01'],
  ['ulan ba ngayong linggo?', '2026-10-28'],
  ['ulan ba this linggo', null],
  ['Linggo ba uulan', null],
  ['forecast for 2026-11-05', '2026-11-05'],
  ['will it rain?', null],
];
for (const [message, want] of asked) test(`askedDay: ${message}`, () => assert.equal(askedDay(message, '2026-10-28'), want));

test('askedDay knows every weekday in both languages', () => {
  const week = [['Thursday', 'Huwebes', '2026-10-29'], ['Friday', 'Biyernes', '2026-10-30'], ['Saturday', 'Sabado', '2026-10-31'],
    ['Sunday', 'sa Linggo', '2026-11-01'], ['Monday', 'Lunes', '2026-11-02'], ['Tuesday', 'Martes', '2026-11-03'], ['Wednesday', 'Miyerkules', '2026-10-28']];
  for (const [en, fil, date] of week) {
    assert.equal(askedDay(`rain on ${en.toLowerCase()}?`, '2026-10-28'), date, en);
    assert.equal(askedDay(`uulan ba ${fil}?`, '2026-10-28'), date, fil);
  }
});

test('askedDay uses the Manila date passed in', () => {
  assert.equal(askedDay('tomorrow', localDate(Date.parse('2026-10-28T23:30:00Z'))), '2026-10-30');
});

test('weatherQuestion keeps the Scout rain intent', () => {
  assert.match('will it rain tomorrow?', weatherQuestion);
  assert.match('mainit ba bukas?', weatherQuestion);
  assert.doesNotMatch('what is a lahar?', weatherQuestion);
});

test('askedDay: "ngayong <weekday>" means that weekday, not today', () => {
  assert.equal(askedDay('Uulan ba ngayong Biyernes?', '2026-10-28'), '2026-10-30');
  assert.equal(askedDay('ulan ba ngayong linggo?', '2026-10-28'), '2026-10-28');
});

test('askedDay tolerates common misspellings of tomorrow', () => {
  for (const m of ['will it rain tommorow?', 'tomorow?', 'tommorrow', "tommorow's weather", 'tmrw', 'tmr rain?'])
    assert.equal(askedDay(m, '2026-10-28'), '2026-10-29', m);
});

test('askedDay reads month-day dates in English and Filipino', () => {
  assert.equal(askedDay('weather on October 29?', '2026-10-28'), '2026-10-29');
  assert.equal(askedDay('Oct 30 forecast', '2026-10-28'), '2026-10-30');
  assert.equal(askedDay('rain on Nov. 3', '2026-10-28'), '2026-11-03');
  assert.equal(askedDay('uulan ba sa Nobyembre 2?', '2026-10-28'), '2026-11-02');
  assert.equal(askedDay('uulan ba sa Okt 31?', '2026-10-28'), '2026-10-31');
  assert.equal(askedDay('rain on January 2?', '2026-12-30'), '2027-01-02', 'a month already past rolls to next year');
  assert.equal(askedDay('rain on October 45?', '2026-10-28'), null);
});

test('weatherQuestion tolerates "wheather"', () => {
  assert.match("tommorow's wheather", weatherQuestion);
});

test('askedDay: the day after tomorrow is two days out', () => {
  assert.equal(askedDay('rain the day after tomorrow?', '2026-10-28'), '2026-10-30');
  assert.equal(askedDay('uulan ba sa makalawa?', '2026-10-28'), '2026-10-30');
});

test('weatherQuestion counts a bare misspelled tomorrow', () => {
  assert.match('tommorow?', weatherQuestion);
  assert.match('tmrw?', weatherQuestion);
});

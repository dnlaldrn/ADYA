import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSynopsis, insideCount, shouldAlert, weatherUrl } from '../../server/live/lpa.mjs';

const real = 'Northeast Monsoon affecting Northern Luzon. Easterlies affecting the rest of the country.';
const page = readFileSync(new URL('./fixtures/pagasa/weather-2026-11-05.html', import.meta.url), 'utf8');
const withSynopsis = text => page.replace(real, text);

test('parses the real page', () => {
  assert.equal(weatherUrl, 'https://www.pagasa.dost.gov.ph/weather');
  const parsed = parseSynopsis(page);
  assert.equal(parsed.issuedAt, '2026-11-04T20:00:00.000Z');
  assert.equal(parsed.synopsis, real);
  assert.deepEqual(parsed.lpas, []);
});

test('LPA inside PAR', () => {
  const parsed = parseSynopsis(withSynopsis('Low Pressure Area (LPA) was estimated at 545 km East of Hinatuan, Surigao del Sur. Easterlies affecting the rest of the country.'));
  assert.deepEqual(parsed.lpas, [{ text: 'Low Pressure Area (LPA) was estimated at 545 km East of Hinatuan, Surigao del Sur.', insidePar: true }]);
  assert.equal(insideCount(parsed), 1);
});

test('LPA outside PAR', () => {
  const parsed = parseSynopsis(withSynopsis('The LPA was estimated at 1,450 km East of Eastern Visayas (outside PAR).'));
  assert.equal(parsed.lpas[0].insidePar, false);
  assert.equal(insideCount(parsed), 0);
});

test('two LPAs count only the one inside PAR', () => {
  const parsed = parseSynopsis(withSynopsis('LPA 1 was estimated at 300 km East of Virac. Another LPA was estimated far east (outside PAR).'));
  assert.equal(parsed.lpas.length, 2);
  assert.equal(insideCount(parsed), 1);
});

// Real PAGASA pages from the Wayback Machine (web.archive.org/web/<stamp>id_/https://www.pagasa.dost.gov.ph/weather).
test('archived real LPA bulletins', () => {
  const cases = [
    // 20250916173958: Tropical Depression "MIRASOL" plus "Meanwhile, the LPA …" — only the LPA counts.
    ['weather-2025-09-16.html', '2025-09-16T08:00:00.000Z', [true], 'Meanwhile, the Low Pressure Area (LPA) was estimated at 660 km West of Calapan City, Oriental Mindoro (13.3°N, 115.1°E).'],
    // 20260506050633: page also has an "OUTSIDE PAR" tropical cyclone table, which the parser must ignore.
    ['weather-2026-05-06.html', '2026-05-05T20:00:00.000Z', [true], 'At 3:00 AM today, the Low Pressure Area (LPA) was estimated based on all available data at 670 km East of Hinatuan, Surigao del Sur (8.5°N, 132.4°E).'],
    // 20260524152905: only the trough is mentioned.
    ['weather-2026-05-24.html', '2026-05-24T08:00:00.000Z', [], null],
    // 20260630164700: position given as coastal waters, no distance.
    ['weather-2026-06-30.html', '2026-06-30T08:00:00.000Z', [true], 'At 3:00 PM today, the Low Pressure Area (LPA) was estimated based on all available data over the coastal waters of Gasan, Marinduque (13.3°N, 121.7°E).'],
  ];
  for (const [file, issuedAt, insidePar, lastText] of cases) {
    const parsed = parseSynopsis(readFileSync(new URL(`./fixtures/pagasa/${file}`, import.meta.url), 'utf8'));
    assert.equal(parsed.issuedAt, issuedAt, file);
    assert.deepEqual(parsed.lpas.map(lpa => lpa.insidePar), insidePar, file);
    assert.equal(parsed.lpas.at(-1)?.text ?? null, lastText, file);
  }
  // Real synopses from older archived pages (pre-July 2025 layout), run through the current page.
  const older = [
    // 20250506083548: two LPAs in separate sentences.
    ['At 3:00 PM today, a Low Pressure Area (LPA) was estimated based on all available data at 190 km East Northeast of Borongan City, Eastern Samar (12.2°N, 127.1°E). Meanwhile, the other Low Pressure Area (LPA) was estimated based on all available data at 415 km West of Abucay, Bataan (14.8°N, 116.6°E). Easterlies affecting the rest of the country.', 2],
    // 20220705104048: a following "It …" sentence that is not about PAR.
    ['At 3:00 PM today, the Low Pressure Area (LPA) was estimated based on all available data at 365 km East of Catarman, Northern Samar (12.4°N, 128.0°E). It is embedded along the Intertropical Convergence Zone (ITCZ) affecting Southern Luzon, Visayas, and Mindanao.', 1],
    // 20221103004937: former tropical cyclone name in braces.
    ['At 3:00 AM today, the Low Pressure Area (LPA) {formerly &quot;Queenie&quot;} was estimated based on all available data at 420 km East of General Santos City (6.1°N, 128.9°E).', 1],
    // 20230403032213
    ['Trough of a Low Pressure Area (LPA) affecting Mindanao.', 0],
  ];
  for (const [synopsis, inside] of older) {
    const parsed = parseSynopsis(withSynopsis(synopsis));
    assert.equal(parsed.lpas.length, inside, synopsis);
    assert.equal(insideCount(parsed), inside, synopsis);
  }
});

test('"LPA" matches only as a whole word', () => {
  assert.deepEqual(parseSynopsis(withSynopsis('Northeast Monsoon (Amihan) affecting Luzon. HELPAID notice.')).lpas, []);
});

test('throws on missing synopsis or issued label', () => {
  assert.throws(() => parseSynopsis('<html><body>maintenance</body></html>'));
  assert.throws(() => parseSynopsis(page.replace(/Issued at:[^<]*/, '')));
});

test('throws instead of truncating a synopsis with a nested div', () => {
  assert.throws(() => parseSynopsis(page.replace(`<p>${real}</p>`, `<div><p>${real}</p></div><p>The LPA was estimated at 545 km East of Hinatuan.</p>`)), /nested div/);
});

test('wording probes', () => {
  const probes = [
    ['Low Pressure Area (LPA) was estimated at 545 km East of Hinatuan, Surigao del Sur. Trough of LPA affecting Mindanao.', 1, 1],
    ['Trough of the LPA affecting Mindanao.', 0, 0],
    ['The LPA was estimated at 1,450 km East of Gen. Santos City (outside PAR).', 1, 0],
    ['The LPA was estimated at 1,450 km East of Mindanao. It is outside PAR.', 1, 0],
    ['The LPA outside the PAR was estimated at 1,500 km East of Luzon.', 1, 0],
    ['The LPA was last tracked 1,600 km East of Luzon, outside the Philippine Area of Responsibility.', 1, 0],
    ['The LPA east of Mindanao has developed into a Tropical Depression and was estimated at 400 km East of Davao.', 0, 0],
    ['Two LPAs were estimated at 300 km East of Virac and 600 km East of Mindanao.', 2, 2],
    // Another system's "outside PAR" in the next sentence must not flip an inside LPA.
    ['The LPA was estimated at 300 km East of Virac, Catanduanes. Typhoon "Fung-wong" outside PAR was estimated at 1,800 km East of Northern Luzon.', 1, 1],
    ['The LPA was estimated at 300 km East of Virac, Catanduanes. Tropical Storm outside the PAR is not expected to enter.', 1, 1],
    ['The LPA was estimated at 1,450 km East of Mindanao. This is outside PAR.', 1, 0],
    // Close-to-land phrasing without a distance.
    ['Low Pressure Area (LPA) over the coastal waters of Hinatuan, Surigao del Sur.', 1, 1],
    ['LPA near Catanduanes.', 1, 1],
    ['The LPA is expected to bring rains over Mindanao.', 0, 0],
  ];
  for (const [synopsis, total, inside] of probes) {
    const parsed = parseSynopsis(withSynopsis(synopsis));
    assert.equal(parsed.lpas.length, total, synopsis);
    assert.equal(insideCount(parsed), inside, synopsis);
  }
  const gen = 'The LPA was estimated at 1,450 km East of Gen. Santos City (outside PAR).';
  assert.equal(parseSynopsis(withSynopsis(`${gen} Easterlies affecting the rest of the country.`)).lpas[0].text, gen);
});

test('shouldAlert fires once per new issue that raises the inside count', () => {
  const at = (issuedAt, insideCount) => ({ issuedAt, insideCount });
  const [t1, t2, t3] = ['2026-11-04T20:00:00.000Z', '2026-11-05T02:00:00.000Z', '2026-11-05T08:00:00.000Z'];
  assert.equal(shouldAlert(null, at(t1, 1)), false);
  assert.equal(shouldAlert(at(t1, 0), at(t1, 1)), false);
  assert.equal(shouldAlert(at(t1, 0), at(t2, 1)), true);
  assert.equal(shouldAlert(at(t1, 1), at(t2, 1)), false);
  assert.equal(shouldAlert(at(t1, 1), at(t2, 2)), true);
  assert.equal(shouldAlert(at(t1, 1), at(t2, 0)), false);
  assert.equal(shouldAlert(at(t2, 0), at(t3, 1)), true);
  assert.equal(shouldAlert(at(t2, 0), at(t1, 1)), false); // older (stale) bulletin
});

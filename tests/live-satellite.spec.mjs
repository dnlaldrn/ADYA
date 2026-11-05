import { test, expect } from '@playwright/test';
import { installBasemapFixture, installArchiveFixture } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';
import { selectHeaderLanguage } from './helpers/header.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const times = Array.from({ length: 12 }, (_, i) => new Date(Date.now() - (12 - i) * 10 * 60e3).toISOString().slice(0, 17) + '00Z');
const envelope = (status = 'ok') => ({
  feed: 'satellite', kind: 'imagery',
  source: { agency: 'NASA GIBS / JMA', dataset: 'Himawari AHI Band 13 Clean Infrared', url: 'https://earthdata.nasa.gov/gibs', license: 'NASA open data; attribution required' },
  issuedAt: status === 'unavailable' ? null : times.at(-1), fetchedAt: new Date().toISOString(), status,
  data: status === 'unavailable' ? null : { times, tiles: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Himawari_AHI_Band13_Clean_Infrared/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', maxzoom: 6 },
});

const rainfall = point => ({
  feed: 'rainfall', kind: 'observed',
  source: { agency: 'NASA GPM / GIBS', dataset: 'IMERG Early Run precipitation rate, 30-minute average (satellite estimate)', url: 'https://gpm.nasa.gov/data/imerg', license: 'NASA open data; attribution requested' },
  issuedAt: times.at(-1), fetchedAt: new Date().toISOString(), status: 'ok',
  data: { times: [times.at(-1)], tiles: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate_30min/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png', maxzoom: 6, legend: 'https://gibs.earthdata.nasa.gov/legends/GPM_Precipitation_Rate_H.svg', point },
});

const signalAlert = {
  identifier: 'tcw-batangas-2', sent: new Date(Date.now() - 3600e3).toISOString(), status: 'Actual', msgType: 'Alert', references: [],
  event: 'Tropical Cyclone Warning', headline: 'Tropical Cyclone Warning : Typhoon Test Signal #2', description: 'Gale-force winds are expected within 24 hours.',
  instruction: 'Secure loose objects.', urgency: 'Expected', severity: 'Moderate', certainty: 'Likely', responseType: 'Prepare',
  expires: new Date(Date.now() + 6 * 3600e3).toISOString(), signal: 2, web: null, ended: false,
  areas: [{ description: 'Batangas', codes: ['041000000'], polygons: [] }], url: 'https://publicalert.pagasa.dost.gov.ph/output/wcp/test.cap',
};
const warningsEnvelope = (alerts, status = 'ok') => ({
  feed: 'warnings', kind: 'official-warning', source: { agency: 'PAGASA-DOST', dataset: 'PAGASA public alerts (CAP 1.2 feed)', url: 'https://publicalert.pagasa.dost.gov.ph/feeds/', license: 'CC BY 4.0' },
  issuedAt: status === 'unavailable' ? null : new Date().toISOString(), fetchedAt: new Date().toISOString(), status,
  data: status === 'unavailable' ? null : { alerts, incomplete: 0 },
});
const photon = state => route => state === 'fail' ? route.fulfill({ status: 503 }) : route.fulfill({ json: { features: [{ properties: { countrycode: 'PH', state, name: 'Test' } }] } });

async function enter(page, { satelliteStatus = 'ok', alerts = [], warningsStatus = 'ok', province = 'Batangas', rainPoint = { area: { lat2: 0.5, lon2: 0.5 }, state: 'rain', min: 2.5119, max: 2.6607, time: times.at(-1) }, eox = route => route.fulfill({ body: png, contentType: 'image/png' }) } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installBasemapFixture(page);
  const manifest = syntheticManifest();
  await installArchiveFixture(page, manifest);
  const counts = { assessments: 0, eox: 0, gibs: 0, imerg: 0 };
  await page.route('**/api/hazard-releases/current', route => route.fulfill({ json: manifest }));
  await page.route('**/api/assessments', route => { counts.assessments++; return route.fulfill({ json: syntheticAssessment() }); });
  await page.route('**/api/live/satellite', route => route.fulfill({ json: envelope(satelliteStatus) }));
  await page.route('**/api/live/warnings', route => route.fulfill({ json: warningsEnvelope(alerts, warningsStatus) }));
  await page.route('https://photon.komoot.io/**', photon(province));
  await page.route('**/api/live/rainfall**', route => route.fulfill({ json: rainfall(new URL(route.request().url()).searchParams.has('lat') ? rainPoint : null) }));
  await page.route('https://tiles.maps.eox.at/**', route => { counts.eox++; return eox(route); });
  await page.route('https://gibs.earthdata.nasa.gov/**', route => { counts.gibs++; if (route.request().url().includes('IMERG')) counts.imerg++; return route.fulfill({ body: png, contentType: 'image/png' }); });
  await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '0.5', lon: '0.5', display_name: 'Synthetic live test point' }] }));
  await page.goto('/');
  await page.getByLabel('Your location').fill('Synthetic live test point');
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tilt map', exact: true })).toBeVisible({ timeout: 60000 });
  return counts;
}

test('satellite basemap toggles, is labeled not live, and keeps the hazard map', async ({ page }) => {
  const counts = await enter(page);
  const map = page.locator('.resident-map');
  await expect(map).toHaveAttribute('data-basemap', 'map');
  const toggle = page.getByRole('button', { name: 'Satellite', exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(map).toHaveAttribute('data-basemap', 'satellite');
  await expect(page.locator('.map-detail-caption')).toContainText('Sentinel-2 Cloudless 2024 · not live');
  await expect.poll(() => counts.eox).toBeGreaterThan(0);
  await toggle.click();
  await expect(map).toHaveAttribute('data-basemap', 'map');
  await expect(page.locator('.map-detail-caption')).not.toContainText('not live');
});

test('satellite tile failure falls back to the street map with a notice', async ({ page }) => {
  await enter(page, { eox: route => route.fulfill({ status: 500 }) });
  await page.getByRole('button', { name: 'Satellite', exact: true }).click();
  await expect(page.getByText('Satellite imagery unavailable · Showing the street map instead.')).toBeVisible();
  await expect(page.locator('.resident-map')).toHaveAttribute('data-basemap', 'map');
});

test('live weather page shows cloud frames without autoplay and returns to the same assessment', async ({ page }) => {
  const counts = await enter(page);
  const assessmentsBefore = counts.assessments;
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  await expect(page).toHaveURL(/\?live$/);
  await expect(page.locator('.resident-header').getByRole('button', { name: 'Live weather' })).toHaveCount(0);
  await expect(page.locator('.resident-map')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Hazard levels in your area' })).toBeVisible();
  await expect(page.locator('.assessment-section.warnings .live-warnings')).toBeVisible();
  await expect(page.locator('.live-map')).toHaveAttribute('data-frame-count', '12');
  const play = page.getByRole('button', { name: 'Play cloud loop' });
  await expect(play).toBeEnabled({ timeout: 30000 });
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText(/Newest image \d+ min ago/)).toBeVisible();
  await expect(page.getByText('Philippine Area of Responsibility (PAR)')).toBeVisible();
  await expect.poll(() => counts.gibs).toBeGreaterThan(0);
  const slider = page.getByLabel('Cloud image time');
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(slider).toHaveValue('0');
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Back to map' }).click();
  await expect(page).not.toHaveURL(/\?live/);
  await expect(page.locator('.live-clouds')).toHaveCount(0);
  await expect(page.locator('.resident-map')).toBeVisible();
  await expect(page.locator('.resident-pin')).toContainText('Synthetic live test point');
  expect(counts.assessments).toBe(assessmentsBefore);
});

test('14-day forecast opens in its own section and leaves the map in place', async ({ page }) => {
  await enter(page);
  const toggle = page.getByRole('button', { name: '14-day forecast', exact: true });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.live-forecast')).toHaveCount(0);
  await toggle.click();
  await expect(page.locator('.forecast .live-forecast')).toBeVisible();
  await expect(page.locator('.resident-map')).toBeVisible();
  await expect(page).not.toHaveURL(/\?live/);
  await page.getByRole('button', { name: 'Hide forecast', exact: true }).click();
  await expect(page.locator('.live-forecast')).toHaveCount(0);
});

test('map layers list no weather rows and the hazard info icon opens its legend in place', async ({ page }) => {
  await enter(page);
  await expect(page.locator('.map-layer-panel')).toBeVisible();
  await expect(page.locator('.map-layer-panel')).not.toContainText('Unavailable');
  await expect(page.locator('.map-layer-panel')).not.toContainText('Official warnings');
  await expect(page.locator('.map-toolbar').getByRole('button', { name: 'Legend' })).toHaveCount(0);
  await expect(page.locator('.map-legend')).toHaveCount(0);
  const flood = page.getByRole('button', { name: 'Details: Flood', exact: true });
  await flood.click();
  await expect(flood).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.hazard-legend-details')).toHaveCount(1);
  await expect(page.locator('.hazard-legend-details .hazard-legend p').first()).toHaveText('Synthetic A');
  await expect(page.getByRole('heading', { name: 'Hazard levels in your area' })).toBeVisible();
  await page.getByRole('button', { name: /^Details: Landslide/ }).click();
  await expect(page.locator('.hazard-legend-details')).toHaveCount(1);
  await expect(flood).toHaveAttribute('aria-expanded', 'false');
});

test('real warnings show in the assessment row without opening live weather', async ({ page }) => {
  await enter(page, { alerts: [signalAlert] });
  const panel = page.locator('.assessment-section.warnings .live-warnings');
  await expect(panel.locator('.warning-card').first()).toContainText('Signal No. 2 · Tropical Cyclone Warning');
  await expect(page.getByRole('heading', { name: 'Official warnings', exact: true })).toBeVisible();
  await expect(page.getByText('Official warning feed is not connected.')).toHaveCount(0);
  await expect(page.locator('.resident-map')).toBeVisible();
});

test("today's weather shows current conditions and 24 hourly rows on the 24-hour clock", async ({ page }) => {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  const hour = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Manila' }).format(new Date());
  const hours = Array.from({ length: 24 }, (_, i) => ({ time: `${date}T${String(i).padStart(2, '0')}:00`, condition: 'Slight rain', temp: 26, rainMm: 0.4, rainChance: 60, wind: 12 }));
  await page.route('**/api/live/forecast**', route => route.fulfill({ json: {
    feed: 'forecast', kind: 'forecast', source: { agency: 'Open-Meteo', dataset: 'x', url: 'https://open-meteo.com/', license: 'x' }, issuedAt: new Date().toISOString(), fetchedAt: new Date().toISOString(), status: 'ok',
    data: { timezone: 'Asia/Manila', area: { lat2: 0.5, lon2: 0.5 }, days: [{ date, condition: 'Slight rain', code: 61, tempMax: 30, tempMin: 24, rainMm: 5, rainChance: 70, windMax: 20 }], hours,
      current: { time: `${date}T${hour}:15`, condition: 'Overcast', temp: 27, feelsLike: 31, humidity: 84, rainMm: 0.2, wind: 11 } },
  } }));
  await enter(page);
  await page.getByRole('button', { name: "Today's weather", exact: true }).click();
  const panel = page.locator('.weather .live-today');
  await expect(panel).toContainText(`As of ${hour}:15`);
  await expect(panel.locator('.today-facts')).toContainText('Feels like31°C');
  const rows = panel.locator('tbody tr');
  await expect(rows).toHaveCount(24);
  await expect(rows.first().getByRole('rowheader')).toHaveText('00:00');
  await expect(rows.last().getByRole('rowheader')).toHaveText('23:00');
  await expect(panel.locator('tr[aria-current="time"]').getByRole('rowheader')).toHaveText(`${hour}:00`);
  await selectHeaderLanguage(page, 'Filipino');
  await expect(panel.getByRole('heading', { name: 'Panahon ngayon' })).toBeVisible();
  await expect(rows.first()).toContainText('Mahinang ulan');
});

test('unavailable satellite feed says so and offers no player', async ({ page }) => {
  await enter(page, { satelliteStatus: 'unavailable' });
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  await expect(page.getByText('Live clouds unavailable. Satellite image times could not be checked.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play cloud loop' })).toHaveCount(0);
  await selectHeaderLanguage(page, 'Filipino');
  await expect(page.getByRole('button', { name: 'Bumalik sa mapa' })).toBeVisible();
});

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`mobile satellite status and playback stay visible at ${viewport.width}px`, async ({ page }) => {
    const cameraWarnings = [];
    page.on('console', message => {
      if (message.text().includes('Map cannot fit')) cameraWarnings.push(message.text());
    });
    await page.setViewportSize(viewport);
    await enter(page);
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route('**/api/live/satellite', async route => {
      await pending;
      await route.fulfill({ json: envelope() });
    });
    await page.getByRole('button', { name: 'Live weather', exact: true }).click();
    const controls = page.locator('.live-controls');
    const status = controls.locator('p[role="status"]');
    await expect(controls).toHaveAttribute('data-status', 'loading');
    await expect(status).toBeInViewport({ ratio: 1 });
    release();
    await expect(controls).toHaveAttribute('data-status', 'ok');
    const play = page.getByRole('button', { name: 'Play cloud loop', exact: true });
    await expect(play).toBeEnabled();
    await expect(play).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.live-clouds .maplibregl-ctrl-attrib')).toBeInViewport({ ratio: 1 });
    const playBox = await play.boundingBox();
    expect(playBox.width).toBeGreaterThanOrEqual(44);
    expect(playBox.height).toBeGreaterThanOrEqual(44);
    await play.click();
    await page.getByRole('button', { name: 'Pause cloud loop', exact: true }).click();
    const slider = page.getByRole('slider', { name: 'Cloud image time' });
    await expect(slider).toBeInViewport({ ratio: 1 });
    await slider.fill('0');
    await expect(slider).toHaveValue('0');
    await expect(controls).toHaveJSProperty('scrollTop', 0);

    await page.getByRole('button', { name: 'Back to map', exact: true }).click();
    await expect(controls).toHaveCount(0);
    await page.route('**/api/live/satellite', route => route.fulfill({ json: envelope('stale') }));
    await page.getByRole('button', { name: 'Live weather', exact: true }).click();
    await expect(controls).toHaveAttribute('data-status', 'stale');
    await expect(status).toBeInViewport({ ratio: 1 });
    await expect(status).toContainText('Stale');
    await expect(play).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `.impeccable/review/mobile-after/live-stale-${viewport.width}.png`, fullPage: true });
    await selectHeaderLanguage(page, 'Filipino');
    await expect(status).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('slider', { name: 'Oras ng larawan ng ulap' })).toBeInViewport({ ratio: 1 });
    expect(cameraWarnings).toEqual([]);
  });
}

test('landscape satellite camera fits beside the sheet without padding warnings', async ({ page }) => {
  const cameraWarnings = [];
  page.on('console', message => {
    if (message.text().includes('Map cannot fit')) cameraWarnings.push(message.text());
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await enter(page);
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  const play = page.getByRole('button', { name: 'Play cloud loop', exact: true });
  await expect(play).toBeEnabled();
  await expect(play).toBeInViewport({ ratio: 1 });
  await play.click();
  await page.getByRole('button', { name: 'Pause cloud loop', exact: true }).click();
  expect(cameraWarnings).toEqual([]);
  await page.screenshot({ path: '.impeccable/review/mobile-after/live-landscape-844.png', fullPage: true });
});

test('rainfall overlay toggles with its colour key and the area reading shows a range', async ({ page }) => {
  const counts = await enter(page);
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  const panel = page.locator('.live-rain');
  await expect(panel).toHaveAttribute('data-status', 'ok');
  await expect(panel.locator('.live-reading')).toContainText('Your area');
  await expect(panel.locator('.live-reading')).toContainText('2.5–2.7 mm/h');
  await expect(panel).toContainText(/30-min average from .+ · \d+ h ago/);
  const map = page.locator('.live-map');
  await expect(map).toHaveAttribute('data-rainfall', 'hidden');
  expect(counts.imerg).toBe(0);
  await panel.getByLabel('Show rainfall on the map').check();
  await expect(map).toHaveAttribute('data-rainfall', 'shown');
  await expect(panel.getByRole('img', { name: /Rain rate colour key/ })).toBeVisible();
  await expect.poll(() => counts.imerg).toBeGreaterThan(0);
  await selectHeaderLanguage(page, 'Filipino');
  await expect(panel.locator('.live-reading')).toContainText('2.5–2.7 mm/oras');
});

test('missing satellite reading is said plainly, never as no rain', async ({ page }) => {
  await enter(page, { rainPoint: { area: { lat2: 0.5, lon2: 0.5 }, state: 'nodata', time: times.at(-1) } });
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  await expect(page.locator('.live-reading')).toHaveText(/No satellite estimate for this spot/);
  await expect(page.locator('.live-reading')).toHaveAttribute('data-state', 'nodata');
});

test('a Batangas storm signal shows first under Your area and badges the header', async ({ page }) => {
  await enter(page, { alerts: [signalAlert] });
  const live = page.getByRole('button', { name: 'Live weather · 1 warning' });
  await expect(live).toBeVisible();
  await live.click();
  const panel = page.locator('.live-warnings');
  await expect(panel).toHaveAttribute('data-status', 'ok');
  await expect(panel.locator('.warning-card').first()).toContainText('Signal No. 2 · Tropical Cyclone Warning');
  await expect(panel).toContainText('Your area');
  await expect(panel.getByRole('link', { name: 'Original PAGASA alert' })).toHaveAttribute('href', signalAlert.url);
  // The map sits beside the panel on desktop, so reading order is what keeps warnings first.
  const warningsFirst = await panel.evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector('.live-clouds')) & Node.DOCUMENT_POSITION_FOLLOWING));
  expect(warningsFirst).toBe(true);
  await selectHeaderLanguage(page, 'Filipino');
  await expect(panel).toContainText('Iyong lugar');
});

test('outside Batangas the signal is listed elsewhere and the area message never says safe', async ({ page }) => {
  await enter(page, { alerts: [signalAlert], province: 'Laguna' });
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  const panel = page.locator('.live-warnings');
  await expect(panel.locator('.warning-none')).toContainText('No PAGASA public alert currently lists your area. Other advisories may not appear in this feed.');
  await expect(panel.getByText('Elsewhere in the Philippines (1)')).toBeVisible();
  await expect(panel).not.toContainText(/\bsafe\b/i);
});

test('unconfirmed province puts Batangas alerts under "May apply to your area"', async ({ page }) => {
  await enter(page, { alerts: [signalAlert], province: 'fail' });
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  await expect(page.locator('.live-warnings')).toContainText('May apply to your area');
  await expect(page.locator('.live-warnings')).toContainText('Your province could not be confirmed.');
});

test('warnings that cannot be checked say so, never "no warnings"', async ({ page }) => {
  await enter(page, { warningsStatus: 'unavailable' });
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  await expect(page.locator('.warning-unavailable')).toHaveText('Warnings could not be checked. This does not mean there are none. Listen to PAGASA and local radio.');
});

test('Scout sends the question without coordinates in the text, plus the province flag', async ({ page }) => {
  await enter(page, { alerts: [signalAlert] });
  let body;
  await page.route('**/api/chat', route => { body = route.request().postDataJSON(); return route.fulfill({ json: { response: 'Signal No. 2 is in effect for Batangas (PAGASA, 2:05 PM).' } }); });
  await page.getByRole('button', { name: /Ask Scout/ }).first().click();
  await page.getByLabel('Ask Scout a question').fill('Is there a typhoon signal here?');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByRole('log', { name: "Scout's reply" })).toContainText('(PAGASA, 2:05 PM)');
  expect(body.message).toBe('Is there a typhoon signal here?');
  expect(body.batangas).toBe(true);
  expect(typeof body.latitude).toBe('number');
});

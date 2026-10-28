import { test, expect } from '@playwright/test';
import { installBasemapFixture, installArchiveFixture } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';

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
  await expect(page.getByRole('heading', { name: 'Live weather' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Official warnings · PAGASA' })).toBeVisible();
  await expect(page.locator('.live-map')).toHaveAttribute('data-frame-count', '12');
  const play = page.getByRole('button', { name: 'Play cloud loop' });
  await expect(play).toBeEnabled({ timeout: 30000 });
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText(/Newest image \d+ min ago/)).toBeVisible();
  await expect.poll(() => counts.gibs).toBeGreaterThan(0);
  const slider = page.getByLabel('Cloud image time');
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(slider).toHaveValue('0');
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Back to my assessment' }).click();
  await expect(page).not.toHaveURL(/\?live/);
  await expect(page.locator('.resident-pin')).toContainText('Synthetic live test point');
  expect(counts.assessments).toBe(assessmentsBefore);
});

test('unavailable satellite feed says so and offers no player', async ({ page }) => {
  await enter(page, { satelliteStatus: 'unavailable' });
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  await expect(page.getByText('Live clouds unavailable. Satellite image times could not be checked.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play cloud loop' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Filipino', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Live na panahon' })).toBeVisible();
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
  await page.getByRole('button', { name: 'Filipino', exact: true }).click();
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
  const order = await page.evaluate(() => ['.live-warnings', '.live-clouds'].map(s => document.querySelector(s).getBoundingClientRect().top));
  expect(order[0]).toBeLessThan(order[1]);
  await page.getByRole('button', { name: 'Filipino', exact: true }).click();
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

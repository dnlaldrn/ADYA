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

async function enter(page, { satelliteStatus = 'ok', eox = route => route.fulfill({ body: png, contentType: 'image/png' }) } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installBasemapFixture(page);
  const manifest = syntheticManifest();
  await installArchiveFixture(page, manifest);
  const counts = { assessments: 0, eox: 0, gibs: 0 };
  await page.route('**/api/hazard-releases/current', route => route.fulfill({ json: manifest }));
  await page.route('**/api/assessments', route => { counts.assessments++; return route.fulfill({ json: syntheticAssessment() }); });
  await page.route('**/api/live/satellite', route => route.fulfill({ json: envelope(satelliteStatus) }));
  await page.route('https://tiles.maps.eox.at/**', route => { counts.eox++; return eox(route); });
  await page.route('https://gibs.earthdata.nasa.gov/**', route => { counts.gibs++; return route.fulfill({ body: png, contentType: 'image/png' }); });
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
  await expect(page.getByText('Official warnings not yet connected')).toBeVisible();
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

import { test, expect } from '@playwright/test';
import { installBasemapFixture, installArchiveFixture } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';
import { mkdir } from 'node:fs/promises';

async function enter(page, demo, facilityResponse) {
  await installBasemapFixture(page);
  if (facilityResponse) await page.route('https://overpass-api.de/api/interpreter', typeof facilityResponse === 'function' ? facilityResponse : route => route.fulfill(facilityResponse));
  if (demo) {
    await page.goto('/?demo');
  } else {
    const manifest = syntheticManifest();
    await installArchiveFixture(page, manifest);
    await page.route('**/api/hazard-releases/current', route => route.fulfill({ json: manifest }));
    await page.route('**/api/assessments', route => route.fulfill({ json: syntheticAssessment() }));
    await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '0.5', lon: '0.5', display_name: 'Synthetic terrain test point' }] }));
    await page.goto('/');
    await page.getByLabel('Your location').fill('Synthetic terrain test point');
    await page.getByRole('button', { name: 'Go', exact: true }).click();
  }
  await expect(page.getByRole('button', { name: 'Tilt map', exact: true })).toBeVisible({ timeout: 60000 });
}

for (const demo of [false, true]) {
  test(`critical facilities persist through hazard changes and local zoom (${demo ? 'demo' : 'release'})`, async ({ page }) => {
    test.setTimeout(90000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const lat = demo ? 14.656 : 0.502, lon = demo ? 121.041 : 0.492;
    await enter(page, demo, { json: { elements: [
      { type: 'node', id: 1, lat, lon, tags: { amenity: 'hospital', name: '<Test Hospital>' } },
      { type: 'way', id: 2, center: { lat: lat + 0.002, lon: lon + 0.002 }, tags: { amenity: 'police', name: 'Test Police' } },
      { type: 'node', id: 3, lat: lat - 0.002, lon: lon - 0.002, tags: { amenity: 'school', name: 'Test School', 'operator:type': 'government' } },
      { type: 'node', id: 4, lat: lat + 0.004, lon: lon - 0.002, tags: { amenity: 'fire_station', name: 'Test Fire' } },
      { type: 'node', id: 5, lat: lat - 0.004, lon: lon + 0.002, tags: { 'emergency:social_facility': 'shelter', name: 'Test Evacuation' } },
      { type: 'node', id: 6, lat: lat + 0.1, lon, tags: { amenity: 'hospital', name: 'Distant Hospital' } },
      { type: 'node', id: 7, lat: lat + 0.008, lon: lon + 0.008, tags: { amenity: 'townhall', name: 'Test Barangay Hall' } },
    ] } });
    await page.getByRole('button', { name: 'Hide assessment', exact: true }).click();
    await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await expect(page.locator('.map-facility-marker')).toHaveCount(6);
    for (const [badge, file] of [['H', 'hospital.svg'], ['P', 'police-station.svg'], ['F', 'fire-station.png'], ['E', 'evacuation-center.png'], ['G', 'barangay-hall.svg'], ['S', 'school.svg']]) {
      const icon = page.locator(`.map-facility-marker[data-category="${badge}"] img`);
      await expect(icon).toHaveAttribute('src', `/icons/facilities/${file}`);
      await expect.poll(() => icon.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    }
    await expect(page.locator('.facility-category-key img')).toHaveCount(6);
    await expect(page.locator('.map-facilities-caption')).toContainText('Within 2 km of your pin');
    const caption = page.locator('.map-facilities-caption');
    const captionToggle = caption.locator('summary');
    await captionToggle.focus();
    await page.keyboard.press('Enter');
    await expect(caption).toHaveJSProperty('open', false);
    await expect(caption.getByText('Within 2 km of your pin', { exact: false })).toBeHidden();
    await expect(page.locator('.map-facility-marker')).toHaveCount(6);
    await page.keyboard.press('Enter');
    await expect(caption).toHaveJSProperty('open', true);
    await expect(caption.getByText('Within 2 km of your pin', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Distant Hospital · Hospital' })).toHaveCount(0);
    const hospital = page.getByRole('button', { name: '<Test Hospital> · Hospital', exact: true });
    await hospital.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.maplibregl-popup')).toContainText('<Test Hospital>');
    await expect(page.locator('.maplibregl-popup')).toContainText('Confirm services');
    await expect(page.locator('.map-inspection')).toHaveCount(0);
    await page.getByRole('button', { name: 'Close popup', exact: true }).click();
    await expect(hospital).toBeFocused();
    await page.getByLabel(demo ? 'Rain-induced landslide (sample)' : 'Landslide susceptibility', { exact: true }).check();
    await expect(hospital).toBeVisible();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(hospital).toBeVisible();
    for (let index = 0; index < 3; index++) await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await expect(page.locator('.resident-map')).toHaveAttribute('data-map-level', 'regional');
    await expect(hospital).toBeHidden();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(hospital).toBeVisible();
    if (!demo) {
      await page.getByRole('button', { name: 'Recenter', exact: true }).click();
      await expect(page.locator('.resident-map')).toHaveAttribute('data-map-zoom', '13.1');
      let lastQuery;
      await page.unroute('https://overpass-api.de/api/interpreter');
      await page.route('https://overpass-api.de/api/interpreter', route => {
        lastQuery = new URLSearchParams(route.request().postData()).get('data');
        return route.fulfill({ json: { elements: [] } });
      });
      await page.getByRole('button', { name: 'Drop pin', exact: true }).click();
      await hospital.click();
      await expect(page.locator('.map-pin-help')).toHaveCount(0);
      await expect(page.locator('.maplibregl-popup')).toHaveCount(0);
      await expect(page.locator('.map-facility-marker')).toHaveCount(0);
      await expect.poll(() => lastQuery).toContain('[bbox:');
      const bounds = lastQuery.match(/\[bbox:([^\]]+)\]/)[1].split(',').map(Number);
      expect((bounds[0] + bounds[2]) / 2).toBeCloseTo(lat, 3);
    }
    await page.screenshot({ path: `.impeccable/review/facilities-${demo ? 'demo' : 'release'}.png` });
  });
}

test('facility service failures preserve assessment and can recover on pan', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page, true, { status: 503 });
  await expect(page.locator('.map-facilities-caption')).toContainText('Facilities unavailable');
  await page.locator('.map-facilities-caption summary').click();
  await expect(page.locator('.map-facilities-caption')).toHaveJSProperty('open', false);
  await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toBeVisible();
  await page.locator('.map-facilities-caption summary').click();
  await expect(page.getByText('Map unavailable', { exact: true })).toHaveCount(0);
  await page.unroute('https://overpass-api.de/api/interpreter');
  await page.route('https://overpass-api.de/api/interpreter', route => route.fulfill({ json: { elements: [{ type: 'node', id: 1, lat: 14.656, lon: 121.041, tags: { amenity: 'hospital', name: 'Retained hospital' } }] } }));
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(page.locator('.map-facility-marker')).toHaveCount(1);
  await page.unroute('https://overpass-api.de/api/interpreter');
  await page.route('https://overpass-api.de/api/interpreter', route => route.fulfill({ status: 503 }));
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await expect(page.locator('.map-facilities-caption')).toContainText('Within 2 km of your pin');
  await expect(page.getByRole('button', { name: 'Retained hospital · Hospital' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '.impeccable/review/facilities-mobile.png' });
});

test('local map movements reuse an in-flight nearby-facility request', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let requests = 0, release;
  const pending = new Promise(resolve => { release = resolve; });
  await enter(page, true, async route => {
    requests++;
    await pending;
    await route.fulfill({ json: { elements: [] } });
  });
  // Development StrictMode replays the initial effect; map movements must add no requests.
  await expect.poll(() => requests).toBe(2);
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  // Allow the move debounce to fire while the original response is still pending.
  await page.waitForTimeout(500);
  expect(requests).toBe(2);
  release();
  await expect(page.locator('.map-facilities-caption')).toContainText('No facilities returned');
});

test.describe('high-DPI rendering', () => {
  test.use({ deviceScaleFactor: 3 });
  for (const demo of [false, true]) {
    test(`resolution is capped while terrain and inspection work (${demo ? 'demo' : 'release'})`, async ({ page }) => {
      test.setTimeout(90000);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await enter(page, demo);
      const dimensions = await page.locator('.map-canvas canvas').evaluate(canvas => ({ width: canvas.width, height: canvas.height, cssWidth: canvas.clientWidth, cssHeight: canvas.clientHeight }));
      expect(dimensions.width).toBe(Math.round(dimensions.cssWidth * 1.5));
      expect(dimensions.height).toBe(Math.round(dimensions.cssHeight * 1.5));
      await page.getByLabel(demo ? 'Rain-induced landslide (sample)' : 'Landslide susceptibility', { exact: true }).check();
      await page.getByRole('button', { name: 'Tilt map', exact: true }).click();
      await expect(page.locator('.resident-map')).toHaveAttribute('data-terrain-state', 'available');
      await page.locator('.map-canvas canvas').click({ position: { x: 430, y: 300 } });
      await expect(page.locator('.map-inspection')).toBeVisible();
      if (!demo) await expect(page.locator('.map-inspection')).toContainText('Synthetic A');
    });
  }
});

for (const demo of [false, true]) {
  test(`zoom updates the panel once after the animation (${demo ? 'demo' : 'release'})`, async ({ page }) => {
    test.setTimeout(90000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enter(page, demo);
    const resolution = await page.locator('.map-canvas canvas').evaluate(canvas => canvas.width / canvas.clientWidth);
    expect(resolution).toBe(1);
    await expect(page.getByLabel('Follow zoom level', { exact: true })).toHaveCount(0);
    await expect(page.locator('.resident-map')).not.toHaveAttribute('data-building-count');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('.resident-map').evaluate(element => {
      window.zoomUpdates = 0;
      new MutationObserver(records => { window.zoomUpdates += records.length; }).observe(element, { attributes: true, attributeFilter: ['data-map-zoom'] });
    });
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(page.locator('.resident-map')).toHaveAttribute('data-map-zoom', '14.1');
    expect(await page.evaluate(() => window.zoomUpdates)).toBe(1);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (let index = 0; index < 4; index++) {
      await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
      await expect(page.locator('.resident-map')).toHaveAttribute('data-map-zoom', (13.1 - index).toFixed(1));
    }
    await expect(page.locator('.resident-map')).toHaveAttribute('data-map-level', 'regional');
    await expect(page.getByLabel(demo ? 'Flood susceptibility (sample)' : 'Flood susceptibility', { exact: true })).toBeChecked();
  });

  test(`3D terrain preserves landslide display and inspection (${demo ? 'demo' : 'release'})`, async ({ page }) => {
    test.setTimeout(90000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enter(page, demo);
    await expect(page.locator('.resident-map')).toHaveAttribute('data-terrain-state', 'inactive');
    await page.getByLabel(demo ? 'Rain-induced landslide (sample)' : 'Landslide susceptibility', { exact: true }).check();
    await page.getByRole('button', { name: 'Tilt map', exact: true }).click();
    await expect(page.locator('.resident-map')).toHaveAttribute('data-terrain-state', 'available');
    await expect(page.locator('.resident-map')).toHaveAttribute('data-map-pitch', 'tilted');
    await expect(page.locator('.map-detail-caption')).toContainText('3D terrain');
    const landslide = page.getByLabel(demo ? 'Rain-induced landslide (sample)' : 'Landslide susceptibility', { exact: true });
    await expect(page.locator('.map-detail-caption')).toContainText(demo ? 'Rain-induced landslide' : 'Landslide susceptibility');
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(page.locator('.resident-map')).toHaveAttribute('data-map-zoom', '14.1');
    await landslide.uncheck();
    await expect(page.locator('.map-detail-caption')).toHaveText('3D terrain · No susceptibility layer selected');
    await page.getByLabel(demo ? 'Flood susceptibility (sample)' : 'Flood susceptibility', { exact: true }).check();
    await expect(page.locator('.map-detail-caption')).toContainText('Flood');
    await expect(page.locator('.map-detail-caption')).not.toContainText('landslide');
    await landslide.check();
    await page.locator('.map-canvas canvas').click({ position: { x: 430, y: 300 } });
    await expect(page.locator('.map-inspection')).toBeVisible();
    if (!demo) await expect(page.locator('.map-inspection')).toContainText('Synthetic A');
    await page.getByRole('button', { name: 'Close inspected point', exact: true }).click();
    await mkdir('.impeccable/review', { recursive: true });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `.impeccable/review/terrain-${demo ? 'demo' : 'release'}-${width}.png` });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Layers', exact: true }).click();
    await page.getByRole('button', { name: 'Recenter', exact: true }).click();
    await expect(page.locator('.resident-map')).toHaveAttribute('data-terrain-state', 'inactive');
    await expect(page.locator('.resident-map')).toHaveAttribute('data-map-pitch', 'top-down');
    await expect(page.getByLabel(demo ? 'Rain-induced landslide (sample)' : 'Landslide susceptibility', { exact: true })).toBeChecked();
    await page.getByRole('button', { name: 'Tilt map', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.resident-map')).toHaveAttribute('data-terrain-state', 'available');
  });

  test(`terrain outage preserves the map and landslide layer (${demo ? 'demo' : 'release'})`, async ({ page }) => {
    test.setTimeout(90000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enter(page, demo);
    await page.route('https://tiles.mapterhorn.com/**', route => route.abort());
    await page.getByLabel(demo ? 'Rain-induced landslide (sample)' : 'Landslide susceptibility', { exact: true }).check();
    await page.getByRole('button', { name: 'Tilt map', exact: true }).click();
    await expect(page.locator('.resident-map')).toHaveAttribute('data-terrain-state', 'unavailable');
    await expect(page.getByText('Map unavailable', { exact: true })).toHaveCount(0);
    await expect(page.locator('.map-detail-caption')).toContainText('Terrain unavailable');
    await page.locator('.map-canvas canvas').click({ position: { x: 430, y: 300 } });
    await expect(page.locator('.map-inspection')).toBeVisible();
  });
}

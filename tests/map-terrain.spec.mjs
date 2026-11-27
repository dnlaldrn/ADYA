import { test, expect } from '@playwright/test';
import { installBasemapFixture, installArchiveFixture } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';
import { mkdir } from 'node:fs/promises';
import { selectHeaderLanguage } from './helpers/header.mjs';

async function enter(page, demo, facilityResponse) {
  await installBasemapFixture(page);
  if (facilityResponse) await page.route('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**', typeof facilityResponse === 'function' ? facilityResponse : route => route.fulfill(facilityResponse));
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
  test(`map context toggles facility markers and clusters without refetching (${demo ? 'demo' : 'release'})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let requests = 0;
    const lat = demo ? 14.656 : 0.502, lon = demo ? 121.041 : 0.492;
    await enter(page, demo, route => {
      requests++;
      return route.fulfill({ json: { elements: [1, 2].map(id => ({ type: 'node', id, lat, lon, tags: { amenity: 'hospital', name: `Hospital ${id}` } })) } });
    });
    const toggle = page.getByRole('checkbox', { name: 'Critical facilities', exact: true });
    await expect(toggle).toBeChecked();
    await expect(page.locator('.map-facility-cluster')).toHaveCount(1);
    const baseline = requests;
    await toggle.uncheck();
    await expect(page.locator('.map-facility-cluster, .map-facility-marker, .map-facilities-caption')).toHaveCount(0);
    await toggle.check();
    await expect(page.locator('.map-facility-cluster')).toHaveCount(1);
    await page.locator('.map-facility-cluster').click();
    await expect(page.locator('.map-facility-marker:visible')).toHaveCount(2);
    await toggle.uncheck();
    await expect(page.locator('.map-facility-marker')).toHaveCount(0);
    expect(requests).toBe(baseline);
  });
  test(`facility clusters zoom into nearby records (${demo ? 'demo' : 'release'})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const lat = demo ? 14.656 : 0.502, lon = demo ? 121.041 : 0.492;
    await enter(page, demo, { json: { elements: [
      { type: 'node', id: 1, lat, lon, tags: { amenity: 'hospital', name: 'Cluster hospital' } },
      { type: 'node', id: 2, lat: lat + 0.0002, lon, tags: { amenity: 'police', name: 'Cluster police' } },
    ] } });
    const cluster = page.getByRole('button', { name: '2 facilities. Expand cluster.', exact: true });
    await expect(cluster).toBeVisible();
    await page.screenshot({ path: `test-results/facility-clusters-${demo ? 'demo' : 'release'}.png` });
    await cluster.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Cluster hospital · Hospital', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cluster police · Police station', exact: true })).toBeVisible();
    for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await expect(cluster).toBeVisible();
  });
}

test('coincident facilities spread, open separately, collapse and support directory selection', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page, true, { json: { elements: [
    { type: 'node', id: 1, lat: 14.656, lon: 121.041, tags: { amenity: 'hospital', name: 'Shared hospital' } },
    { type: 'node', id: 2, lat: 14.656, lon: 121.041, tags: { amenity: 'police', name: 'Shared police' } },
  ] } });
  const cluster = page.getByRole('button', { name: '2 facilities. Expand cluster.', exact: true });
  await cluster.click();
  const hospital = page.getByRole('button', { name: 'Shared hospital · Hospital', exact: true });
  const police = page.getByRole('button', { name: 'Shared police · Police station', exact: true });
  await expect(hospital).toBeVisible();
  await expect(police).toBeVisible();
  const a = await hospital.boundingBox(), b = await police.boundingBox();
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(32);
  await page.screenshot({ path: 'test-results/facility-spread.png' });
  await police.click();
  await expect(page.locator('.maplibregl-popup-content')).toContainText('Shared police');
  await page.keyboard.press('Escape');
  await expect(cluster).toBeVisible();
  await expect(cluster).toBeFocused();
  await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
  await page.getByRole('button', { name: 'Show on map: Shared hospital', exact: true }).click();
  await expect(page.locator('.maplibregl-popup-content')).toContainText('Shared hospital');
  await expect(hospital).toBeVisible();
  await expect(police).toBeVisible();
});

test('facility support starts with five entries and can reveal the full list', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let requests = 0;
  await enter(page, true, route => {
    requests++;
    return route.fulfill({ json: { elements: Array.from({ length: 7 }, (_, index) => ({ type: 'node', id: index + 1, lat: 14.656 + index * 0.0001, lon: 121.041, tags: { amenity: 'hospital', name: `Hospital ${index + 1}` } })) } });
  });
  await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
  const directory = page.locator('.support-facilities');
  await expect(directory.locator('li')).toHaveCount(5);
  await expect(page.locator('.map-facility-marker')).toHaveCount(7);
  const baseline = requests;
  await directory.getByRole('button', { name: 'Show more', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(directory.locator('li')).toHaveCount(7);
  await expect(directory.getByRole('button', { name: 'Show less', exact: true })).toBeFocused();
  await page.setViewportSize({ width: 320, height: 568 });
  await directory.getByRole('button', { name: 'Show less', exact: true }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/facility-show-more-mobile.png' });
  await directory.getByRole('button', { name: 'Show less', exact: true }).click();
  await expect(directory.locator('li')).toHaveCount(5);
  await selectHeaderLanguage(page, 'Filipino');
  await directory.getByRole('button', { name: 'Ipakita ang lahat', exact: true }).click();
  await expect(directory.locator('li')).toHaveCount(7);
  expect(requests).toBe(baseline);
});

for (const demo of [false, true]) {
  test(`hazard support shares facilities with the map (${demo ? 'demo' : 'release'})`, async ({ page }) => {
    test.setTimeout(90000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let requests = 0;
    await enter(page, demo, route => {
      requests++;
      return route.fulfill({ json: { elements: [{ type: 'node', id: 42, lat: demo ? 14.656 : 0.502, lon: demo ? 121.041 : 0.492, tags: { amenity: 'hospital', name: '<Nearby Hospital>' } }] } });
    });
    await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
    const directory = page.locator('.support-facilities');
    await expect(directory).toContainText('<Nearby Hospital>');
    await expect(directory.getByRole('button', { name: 'Show more', exact: true })).toHaveCount(0);
    await expect(directory).toContainText('straight-line');
    await directory.getByRole('button', { name: 'Show on map: <Nearby Hospital>' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/facility-support-${demo ? 'demo' : 'release'}-desktop.png` });
    const baseline = requests;
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await expect(directory).toContainText('<Nearby Hospital>');
    await directory.getByRole('button', { name: 'Show on map: <Nearby Hospital>' }).click();
    await expect(page.locator('.maplibregl-popup-content')).toContainText('<Nearby Hospital>');
    await expect(page.locator('.maplibregl-popup-content a')).toHaveAttribute('href', 'https://www.openstreetmap.org/node/42');
    await expect(page.locator('.maplibregl-popup-content a')).toBeFocused();
    await expect(page.locator('.map-facility-marker')).toBeVisible();
    await page.getByRole('button', { name: 'Close popup', exact: true }).click();
    await directory.getByRole('button', { name: 'Show on map: <Nearby Hospital>' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.maplibregl-popup-content')).toContainText('<Nearby Hospital>');
    expect(requests).toBe(baseline);
    await page.setViewportSize({ width: 320, height: 568 });
    await directory.getByRole('button', { name: 'Show on map: <Nearby Hospital>' }).scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/facility-support-${demo ? 'demo' : 'release'}-mobile.png` });
    await selectHeaderLanguage(page, 'Filipino');
    await expect(directory).toContainText('Ospital');
    expect(requests).toBe(baseline);
  });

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
    for (let index = 0; index < 4; index++) await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(page.locator('.map-facility-marker')).toHaveCount(5);
    await expect(page.locator('.map-facility-marker[data-category="E"]')).toHaveCount(0);
    for (const [badge, glyph] of [['H', 'hospital'], ['P', 'shield'], ['F', 'fire-extinguisher'], ['G', 'landmark'], ['S', 'school']]) {
      const icon = page.locator(`.map-facility-marker[data-category="${badge}"] svg`);
      await expect(icon).toHaveClass(new RegExp(`lucide-${glyph}`));
      await expect(icon).toBeVisible();
    }
    await expect(page.locator('.facility-category-key svg')).toHaveCount(5);
    await expect(page.locator('.map-facilities-caption')).toContainText('Within 2 km of your pin');
    const caption = page.locator('.map-facilities-caption');
    const captionToggle = caption.locator('summary');
    await captionToggle.focus();
    await page.keyboard.press('Enter');
    await expect(caption).toHaveJSProperty('open', false);
    await expect(caption.getByText('Within 2 km of your pin', { exact: false })).toBeHidden();
    await expect(page.locator('.map-facility-marker')).toHaveCount(5);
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
    for (let index = 0; index < 7; index++) await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await expect(page.locator('.resident-map')).toHaveAttribute('data-map-level', 'regional');
    await expect(hospital).toBeHidden();
    await expect(page.locator('.map-facility-cluster').first()).toBeVisible();
    for (let index = 0; index < 6; index++) await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(hospital).toBeVisible();
    if (!demo) {
      await page.getByRole('button', { name: 'Recenter', exact: true }).click();
      await expect(page.locator('.resident-map')).toHaveAttribute('data-map-zoom', '13.1');
      for (let index = 0; index < 3; index++) await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
      await page.locator('.maplibregl-canvas').focus();
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      await expect(hospital).toBeInViewport();
      let lastQuery;
      await page.unroute('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**');
      await page.route('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**', route => {
        lastQuery = new URL(route.request().url()).searchParams.get('data');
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
      await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
      await expect(page.locator('.support-facilities')).toContainText('No facilities returned');
      await expect(page.locator('.support-facilities')).not.toContainText('<Test Hospital>');
    }
    await page.screenshot({ path: `.impeccable/review/facilities-${demo ? 'demo' : 'release'}.png` });
  });
}

test('facility service failures preserve assessment and can recover on pan', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page, true, { status: 503 });
  await expect(page.locator('.map-facilities-caption')).toHaveJSProperty('open', false);
  await page.locator('.map-facilities-caption summary').click();
  await expect(page.locator('.map-facilities-caption')).toHaveJSProperty('open', true);
  await expect(page.locator('.map-facilities-caption')).toContainText('Facilities unavailable');
  await page.locator('.map-facilities-caption summary').click();
  await expect(page.locator('.map-facilities-caption')).toHaveJSProperty('open', false);
  await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toBeVisible();
  await page.locator('.map-facilities-caption summary').click();
  await expect(page.getByText('Map unavailable', { exact: true })).toHaveCount(0);
  await page.unroute('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**');
  await page.route('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**', route => route.fulfill({ json: { elements: [{ type: 'node', id: 1, lat: 14.656, lon: 121.041, tags: { amenity: 'hospital', name: 'Retained hospital' } }] } }));
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(page.locator('.map-facility-marker')).toHaveCount(1);
  await page.unroute('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**');
  await page.route('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**', route => route.fulfill({ status: 503 }));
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
  await expect.poll(() => requests).toBe(1);
  await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
  await expect(page.locator('.support-facilities')).toContainText('Loading critical facilities');
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  // Allow the move debounce to fire while the original response is still pending.
  await page.waitForTimeout(500);
  expect(requests).toBe(1);
  release();
  await expect(page.locator('.map-facilities-caption')).toContainText('No facilities returned');
  await expect(page.locator('.support-facilities')).toContainText('No facilities returned');
});

test('facility support retries independently of the hazard assessment', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page, true, { status: 503 });
  await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
  await expect(page.locator('.support-facilities')).toContainText('Facilities unavailable');
  await page.unroute('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**');
  await page.route('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**', route => route.fulfill({ json: { elements: [] } }));
  await page.getByRole('button', { name: 'Retry facilities' }).click();
  await expect(page.locator('.support-facilities')).toContainText('No facilities returned');
  await expect(page.locator('.hazard-support h2')).toHaveText('Flood');
});

test('facility source records remain usable when the map is unavailable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('https://tiles.openfreemap.org/**', route => route.abort());
  await page.route('https://maps.mail.ru/osm/tools/overpass/api/interpreter?**', route => route.fulfill({ json: { elements: [{ type: 'node', id: 42, lat: 14.656, lon: 121.041, tags: { amenity: 'hospital', name: 'Nearby Hospital' } }] } }));
  await page.goto('/?demo');
  await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
  const directory = page.locator('.support-facilities');
  await expect(directory).toContainText('The map is not ready');
  await expect(directory.getByRole('button', { name: 'Show on map: Nearby Hospital' })).toBeDisabled();
  await expect(directory.getByRole('link', { name: 'View source record' })).toHaveAttribute('href', 'https://www.openstreetmap.org/node/42');
});

test.describe('high-DPI rendering', () => {
  test.use({ deviceScaleFactor: 3 });
  for (const demo of [false, true]) {
    test(`resolution is capped while terrain works without inspection (${demo ? 'demo' : 'release'})`, async ({ page }) => {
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
      await expect(page.locator('.map-inspection')).toHaveCount(0);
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

  test(`3D terrain preserves landslide display without inspection (${demo ? 'demo' : 'release'})`, async ({ page }) => {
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
    await expect(page.locator('.map-inspection')).toHaveCount(0);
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
    await expect(page.locator('.map-inspection')).toHaveCount(0);
  });
}

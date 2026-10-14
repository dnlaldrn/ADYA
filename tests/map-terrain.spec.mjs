import { test, expect } from '@playwright/test';
import { installBasemapFixture, installArchiveFixture } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';
import { mkdir } from 'node:fs/promises';

async function enter(page, demo) {
  await installBasemapFixture(page);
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

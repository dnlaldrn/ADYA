import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';

test.beforeEach(async ({ page }) => { await installBasemapFixture(page); });

test('assessment can close and reopen without losing map or supporting view', async ({ page }) => {
  await page.goto('/?demo');
  await page.getByRole('button', { name: 'Zoom in', exact: true }).waitFor();
  await page.getByLabel('Rain-induced landslide (sample)', { exact: true }).check();
  await page.getByRole('button', { name: 'Details: Flood' }).click();
  const before = await page.locator('.resident-map').boundingBox();
  await page.getByRole('button', { name: 'Hide assessment', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Resident assessment' })).toBeHidden();
  await expect.poll(async () => (await page.locator('.resident-map').boundingBox()).width).toBeGreaterThan(before.width);
  await expect.poll(async () => page.locator('.map-canvas canvas').evaluate(canvas => canvas.getBoundingClientRect().width)).toBe(1440);
  await page.getByRole('button', { name: 'Show assessment', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Flood', exact: true })).toBeVisible();
  await expect(page.getByLabel('Rain-induced landslide (sample)', { exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Hide assessment', exact: true })).toBeFocused();
});

async function searchFromGlobe(page) {
  await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '14.6537', lon: '121.0493', display_name: 'Diliman, Quezon City' }] }));
  await page.getByLabel('Your location').fill('Diliman');
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check this location' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Official warnings', exact: true })).toBeVisible({ timeout: 15000 });
}

test('original globe search transitions to assessment and header search keeps it open', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ADYA', exact: true })).toBeVisible();
  await searchFromGlobe(page);
  await page.getByRole('button', { name: 'Check another location' }).click();
  await expect(page.getByLabel('Search for a location')).toHaveValue('Diliman, Quezon City');
  await expect(page.locator('.earth-hero')).toHaveCount(0);
});

test('source details, unavailable hazard, Prepare, Scout, and language work', async ({ page }) => {
  await page.goto('/?demo');
  await page.getByRole('button', { name: 'Details: Storm surge' }).click();
  await expect(page.getByRole('heading', { name: 'Storm surge', exact: true })).toBeVisible();
  await expect(page.getByText('Not supplied by source').first()).toBeVisible();
  await page.getByRole('button', { name: 'Back to assessment' }).click();
  await expect(page.getByRole('heading', { name: 'Official warnings', exact: true })).toBeFocused();
  await page.getByRole('button', { name: /Prepare/ }).click();
  await expect(page.getByText('Reviewed guidance is not yet available')).toBeVisible();
  await page.getByRole('button', { name: 'Back to assessment' }).click();
  await page.getByRole('button', { name: /Ask Scout/ }).click();
  await page.getByRole('button', { name: 'Explain my flood result' }).click();
  await expect(page.getByText(/The sample flood classification is medium/)).toBeVisible();
  await page.getByRole('button', { name: 'View official warnings' }).click();
  await page.getByRole('button', { name: 'Filipino', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mga opisyal na babala' })).toBeVisible();
});

test('map controls work and no 2D/3D switch exists', async ({ page }) => {
  await page.goto('/?demo');
  await expect(page.getByRole('button', { name: '3D', exact: true })).toHaveCount(0);
  await page.getByLabel('Rain-induced landslide (sample)', { exact: true }).check();
  await expect(page.getByLabel('Flood susceptibility (sample)', { exact: true })).not.toBeChecked();
  await expect(page.getByLabel('Follow zoom level', { exact: true })).not.toBeChecked();
  await page.getByRole('button', { name: 'Legend', exact: true }).click();
  await expect(page.getByText('Legend (Rain-induced landslide)')).toBeHidden();
  await page.getByRole('button', { name: 'Legend', exact: true }).click();
  await page.getByRole('button', { name: 'Recenter', exact: true }).click();
  await page.getByLabel('Follow zoom level', { exact: true }).check();
  await expect(page.getByLabel('Flood susceptibility (sample)', { exact: true })).toBeChecked();
});

test('narrow viewport has no page overflow and retains assessment', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?demo');
  await expect(page.getByRole('heading', { name: 'Official warnings', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await page.getByLabel('Follow zoom level', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Legend', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Layers', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('zoom automatically reveals building detail, preserves top-down and manual layers', async ({ page }) => {
  await page.goto('/?demo');
  await page.getByRole('button', { name: 'Zoom in', exact: true }).waitFor({ timeout: 30000 });
  await expect(page.locator('.resident-map')).not.toHaveAttribute('data-building-count');
  await page.getByLabel('Rain-induced landslide (sample)', { exact: true }).check();
  for (let index = 0; index < 3; index++) {
    const target = Number(await page.locator('.resident-map').getAttribute('data-map-zoom')) + 1;
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect.poll(async () => Number(await page.locator('.resident-map').getAttribute('data-map-zoom'))).toBeGreaterThanOrEqual(target - 0.1);
  }
  await expect(page.locator('.resident-map')).toHaveAttribute('data-map-level', 'detailed');
  await page.locator('[data-map-settled="true"]').waitFor();
  await expect(page.locator('.map-detail-caption')).toContainText('Buildings depend on basemap data');
  await expect(page.locator('.resident-map')).toHaveAttribute('data-map-pitch', 'top-down');
  await expect(page.getByLabel('Rain-induced landslide (sample)', { exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Tilt map', exact: true }).click();
  await expect(page.locator('.resident-map')).toHaveAttribute('data-map-pitch', 'tilted');
  await expect(page.locator('.resident-map')).toHaveAttribute('data-terrain-state', 'available');
  await page.locator('[data-map-settled="true"]').waitFor();
  await page.screenshot({ path: test.info().outputPath('building-detail.png') });
});

test('basemap outage keeps warning and unavailable assessment accessible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('https://tiles.openfreemap.org/**', route => route.abort());
  await page.goto('/?demo');
  await expect(page.getByText('Map unavailable', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Official warnings', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Details: Storm surge' }).click();
  await expect(page.getByRole('heading', { name: 'Storm surge', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Retry map', exact: true }).click();
  await expect(page.getByText('Map unavailable', { exact: true })).toBeVisible();
});

test('all sources disclose missing provenance and preparation phases do not invent guidance', async ({ page }) => {
  await page.goto('/?demo');
  const sourceNames = ['Official warnings', 'Forecast-derived · Sample', 'Sample forecast', 'Sample estimate', 'Flood', 'Rain-induced landslide', 'Storm surge'];
  for (const name of sourceNames) {
    await page.getByRole('button', { name: `Source & details: ${name}`, exact: true }).click();
    await expect(page.getByText('No provider connected · demonstration', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Back to assessment' }).click();
  }
  await page.getByRole('button', { name: /Prepare/ }).click();
  for (const hazard of ['Flood', 'Rain-induced landslide', 'Storm surge']) {
    await page.getByLabel('Hazard', { exact: true }).selectOption(hazard);
    for (const phase of ['Prepare now', 'When conditions worsen', 'During the event', 'After the event']) {
      await page.getByRole('tab', { name: phase, exact: true }).click();
      await expect(page.getByRole('tabpanel')).toContainText(`${hazard} · ${phase}`);
      await expect(page.getByRole('tabpanel')).toContainText('Reviewed guidance is not yet available');
    }
  }
});

test('Scout declines safety guarantees and changing location clears its conversation', async ({ page }) => {
  await page.goto('/?demo');
  await page.getByRole('button', { name: /Ask Scout/ }).click();
  await page.getByLabel('Ask Scout a question').fill('Guarantee a safe evacuation route for my building');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByRole('log')).toContainText('I cannot confirm safety');
  await page.getByRole('button', { name: 'Check another location' }).click();
  await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '13.7565', lon: '121.0583', display_name: 'Batangas City' }] }));
  await page.getByLabel('Search for a location').fill('Batangas');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('option', { name: /Batangas City/ }).click();
  await page.getByRole('button', { name: /Ask Scout/ }).click();
  await expect(page.getByRole('log')).not.toContainText('Guarantee a safe evacuation route');
});

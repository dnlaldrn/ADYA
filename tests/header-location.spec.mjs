import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';

test.beforeEach(async ({ page }) => {
  await page.route('https://photon.komoot.io/api/**', route => route.fulfill({ json: { features: [] } }));
  await installBasemapFixture(page);
  await page.route('**/api/hazard-releases/current', route => route.fulfill({ json: syntheticManifest() }));
  await page.route('**/api/assessments', route => {
    const { latitude, longitude } = route.request().postDataJSON();
    return route.fulfill({ json: syntheticAssessment({ point: { latitude, longitude } }) });
  });
});

test('typing suggests locations without submitting and supports keyboard selection', async ({ page }) => {
  const queries = [];
  await page.route('https://photon.komoot.io/api/**', route => {
    queries.push(new URL(route.request().url()).searchParams.get('q'));
    return route.fulfill({ json: { features: [{ geometry: { type: 'Point', coordinates: [121.0583, 13.7565] }, properties: { name: 'Batangas City', country: 'Philippines', countrycode: 'PH' } }] } });
  });
  await page.goto('/?demo');
  await page.getByRole('button', { name: 'Check another location', exact: true }).click();
  const input = page.getByLabel('Search for a location');
  await expect(input).toBeFocused();
  await input.fill('Ba');
  await page.waitForTimeout(500);
  expect(queries).toEqual([]);
  await input.pressSequentially('tangas', { delay: 30 });
  const option = page.getByRole('option', { name: 'Batangas City, Philippines' });
  await expect(option).toBeVisible();
  expect(queries).toEqual(['Batangas']);
  await expect(input).toBeFocused();
  await input.press('ArrowDown');
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await input.press('Enter');
  await expect(page.locator('.resident-header')).toContainText('Batangas City');
  await expect(page.locator('.earth-hero')).toHaveCount(0);
});

test('clearing or closing search cancels pending suggestions', async ({ page }) => {
  const queries = [];
  await page.route('https://photon.komoot.io/api/**', route => { queries.push(route.request().url()); return route.fulfill({ json: { features: [] } }); });
  await page.goto('/?demo');
  const trigger = page.getByRole('button', { name: 'Check another location', exact: true });
  await trigger.click();
  const input = page.getByLabel('Search for a location');
  await input.fill('Batangas');
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await page.waitForTimeout(600);
  expect(queries).toEqual([]);
  await input.fill('Batangas');
  await input.press('Escape');
  await page.waitForTimeout(600);
  expect(queries).toEqual([]);
  await expect(trigger).toBeFocused();
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 568 }]) {
  test(`header search keeps the map open at ${viewport.width}px and updates the selected location`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?demo');
    const trigger = page.getByRole('button', { name: 'Check another location', exact: true });
    await trigger.click();
    const search = page.getByRole('search', { name: 'Change location' });
    await expect(search).toBeVisible();
    expect(await search.evaluate(element => getComputedStyle(element, '::backdrop').backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    const fieldBounds = await trigger.boundingBox();
    const searchBounds = await search.boundingBox();
    expect(Math.abs(searchBounds.y - fieldBounds.y)).toBeLessThanOrEqual(1);
    await expect(page.locator('.resident-map')).toBeVisible();
    await expect(page.locator('.earth-hero')).toHaveCount(0);
    const input = page.getByLabel('Search for a location', { exact: true });
    await expect(input).toBeFocused();
    await input.fill('Batangas');
    await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [
      { lat: '13.7565', lon: '121.0583', display_name: 'Batangas City, Philippines' },
      { lat: '13.94', lon: '120.73', display_name: 'Balayan, Batangas, Philippines' },
    ] }));
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('option', { name: /Balayan, Batangas/ })).toBeVisible();
    await expect(page.locator('.resident-header')).toContainText('Diliman, Quezon City');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    await page.screenshot({ path: `.impeccable/review/header-search-${viewport.width}.png` });
    const assessmentRequest = page.waitForRequest(request => request.url().endsWith('/api/assessments') && request.method() === 'POST');
    await page.getByRole('option', { name: /Batangas City, Philippines/ }).click();
    expect((await assessmentRequest).postDataJSON()).toMatchObject({ latitude: 13.7565, longitude: 121.0583 });
    await expect(search).toHaveCount(0);
    await expect(page.locator('.resident-header')).toContainText('Batangas City, Philippines');
    await expect(trigger).toBeFocused();
    await expect(page.locator('.resident-map')).toBeVisible();
    await expect(page.locator('.earth-hero')).toHaveCount(0);
    await expect(page.locator('.hazard-row .classification-tag').filter({ hasText: 'Synthetic A' })).toHaveCount(3);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBe(viewport.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  });
}

test('cancel and failed searches preserve the current location and Scout conversation', async ({ page }) => {
  await page.goto('/?demo');
  await page.getByRole('button', { name: /Ask Scout/ }).click();
  await page.getByLabel('Ask Scout a question').fill('Keep this draft');
  const trigger = page.getByRole('button', { name: 'Check another location', exact: true });
  await trigger.click();
  await page.getByLabel('Search for a location', { exact: true }).fill('No matching place');
  await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [] }));
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('search').getByRole('status')).toContainText('No locations found');
  await page.route('https://nominatim.openstreetmap.org/search?**', route => route.abort());
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('search').getByRole('status')).toContainText('Search is unavailable');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(page.getByLabel('Ask Scout a question')).toHaveValue('Keep this draft');
  await expect(page.locator('.resident-header')).toContainText('Diliman, Quezon City');
  await trigger.click();
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(page.getByLabel('Search for a location')).toHaveValue('');
  await expect(page.getByLabel('Search for a location')).toBeFocused();
  await page.mouse.click(10, 150);
  await expect(page.getByRole('search', { name: 'Change location' })).toHaveCount(0);
  await expect(page.getByLabel('Ask Scout a question')).toHaveValue('Keep this draft');
});

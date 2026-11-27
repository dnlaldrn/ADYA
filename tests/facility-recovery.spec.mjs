import { test, expect } from '@playwright/test';
import { installBasemapFixture, installArchiveFixture } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';

const primary = 'https://maps.mail.ru/osm/tools/overpass/api/interpreter?**';
const fallback = 'https://overpass-api.de/api/interpreter?**';
const hospital = { type: 'node', id: 42, lat: 14.656, lon: 121.041, tags: { amenity: 'hospital', name: 'Recovered hospital' } };

test('release hazard details show the facilities directory and map selection', async ({ page }) => {
  await installBasemapFixture(page);
  const manifest = syntheticManifest();
  await installArchiveFixture(page, manifest);
  await page.route('**/api/hazard-releases/current', route => route.fulfill({ json: manifest }));
  await page.route('**/api/assessments', route => route.fulfill({ json: syntheticAssessment() }));
  await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '0.5', lon: '0.5', display_name: 'Synthetic test point' }] }));
  await page.route(primary, route => route.fulfill({ status: 503 }));
  await page.route(fallback, route => route.fulfill({ json: { elements: [{ ...hospital, lat: 0.502, lon: 0.492 }] } }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('Your location').fill('Synthetic test point');
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
  const support = page.locator('.support-facilities');
  await expect(support).toContainText('Recovered hospital');
  await support.getByRole('button', { name: 'Show on map: Recovered hospital', exact: true }).click();
  await expect(page.locator('.maplibregl-popup-content')).toContainText('Recovered hospital');
  await page.getByRole('button', { name: 'Close popup', exact: true }).click();
  let chats = 0;
  await page.route('**/api/chat', route => { chats++; return route.abort(); });
  await page.getByRole('button', { name: /Ask Scout/ }).first().click();
  await page.getByLabel('Ask Scout a question').fill('Where is the nearest hospital based on my location?');
  await page.getByRole('button', { name: 'Send question', exact: true }).click();
  const reply = page.getByRole('log', { name: "Scout's reply" });
  await expect(reply).toContainText('Recovered hospital');
  await expect(reply).toContainText('straight-line distance');
  await expect(reply.getByRole('link', { name: /View source record/ })).toHaveAttribute('href', 'https://www.openstreetmap.org/node/42');
  await reply.getByRole('button', { name: 'Show on map: Recovered hospital', exact: true }).click();
  await expect(page.locator('.maplibregl-popup-content')).toContainText('Recovered hospital');
  expect(chats).toBe(0);
});

for (const failure of ['http', 'network', 'partial']) {
  test(`facility markers recover through fallback after ${failure} failure`, async ({ page }) => {
    await installBasemapFixture(page);
    await page.route(primary, route => failure === 'network'
      ? route.abort('failed')
      : route.fulfill(failure === 'partial'
        ? { json: { elements: [], remark: 'runtime error: timeout' } }
        : { status: 503 }));
    await page.route(fallback, route => route.fulfill({ json: { elements: [hospital] } }));
    await page.goto('/?demo');
    await expect(page.getByRole('button', { name: 'Recovered hospital · Hospital', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
    await expect(page.locator('.support-facilities')).toContainText('Recovered hospital');
  });
}

test('both facility providers failing shows an error and can be retried', async ({ page }) => {
  await installBasemapFixture(page);
  await page.route(primary, route => route.fulfill({ status: 503 }));
  let recovered = false;
  await page.route(fallback, route => route.fulfill(recovered
    ? { json: { elements: [hospital] } }
    : { status: 503 }));
  await page.goto('/?demo');
  await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
  const support = page.locator('.support-facilities');
  await expect(support).toContainText('Facilities unavailable');
  recovered = true;
  await support.getByRole('button', { name: 'Retry facilities', exact: true }).click();
  await expect(support).toContainText('Recovered hospital');
  await expect(page.getByRole('button', { name: 'Recovered hospital · Hospital', exact: true })).toBeVisible();
});

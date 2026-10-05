import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';

test('basemap credits use short labels and retain provider links', async ({ page }) => {
  await installBasemapFixture(page);
  await page.route('https://tiles.openfreemap.org/styles/liberty', route => route.fulfill({ json: {
    version: 8,
    sources: { openmaptiles: { type: 'vector', tiles: ['https://adya-tests.invalid/basemap/{z}/{x}/{y}.pbf'], attribution: 'Data from OpenStreetMap contributors' } },
    layers: [{ id: 'building', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', paint: { 'fill-color': '#d1d8dd' } }],
  } }));
  await page.goto('/?demo');
  const toggle = page.locator('.maplibregl-ctrl-attrib-button');
  await expect(toggle).toBeVisible({ timeout: 30000 });
  if (!await page.locator('.maplibregl-ctrl-attrib-inner').isVisible()) await toggle.click();
  const credits = page.locator('.maplibregl-ctrl-attrib-inner');
  await expect(credits).toHaveText('OpenFreeMap · © OpenMapTiles · © OpenStreetMap');
  await expect(credits.locator('a')).toHaveCount(3);
  await expect(credits.getByRole('link', { name: '© OpenStreetMap', exact: true })).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
  test(`attribution remains clear of map overlays at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installBasemapFixture(page);
    await page.goto('/?demo');
    const toggle = page.locator('.maplibregl-ctrl-attrib-button');
    await expect(toggle).toBeVisible({ timeout: 30000 });
    const noOverlap = async () => {
      const attribution = await page.locator('.maplibregl-ctrl-attrib').boundingBox();
      for (const element of await page.locator('.map-toolbar, .map-legend, .assessment-toggle').all()) {
        const bounds = await element.boundingBox();
        if (!bounds) continue;
        const overlaps = attribution.x < bounds.x + bounds.width && attribution.x + attribution.width > bounds.x && attribution.y < bounds.y + bounds.height && attribution.y + attribution.height > bounds.y;
        expect(overlaps, JSON.stringify({ attribution, overlay: await element.getAttribute('class'), bounds })).toBe(false);
      }
    };
    await noOverlap();
    const initiallyOpen = await page.locator('.maplibregl-ctrl-attrib-inner').isVisible();
    await toggle.click();
    if (initiallyOpen) await expect(page.locator('.maplibregl-ctrl-attrib-inner')).toBeHidden();
    else await expect(page.locator('.maplibregl-ctrl-attrib-inner')).toBeVisible();
    await noOverlap();
    await page.getByRole('button', { name: 'Legend', exact: true }).click();
    await noOverlap();
    await toggle.click();
    await noOverlap();
    await page.locator('.maplibregl-ctrl-attrib-inner').evaluate(element => { element.textContent = 'Synthetic interaction test only · '.repeat(12); });
    await noOverlap();
    if (await page.getByRole('button', { name: 'Legend', exact: true }).getAttribute('aria-pressed') === 'false') await page.getByRole('button', { name: 'Legend', exact: true }).click();
    await noOverlap();
    await page.screenshot({ path: `.impeccable/review/map-attribution-${viewport.width}.png` });
  });
}

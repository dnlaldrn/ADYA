import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';

for (const viewport of [{ width: 1440, height: 900 }, { width: 800, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
  test(`legend fits the map without covering controls at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installBasemapFixture(page);
    await page.goto('/?demo');
    await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toBeVisible({ timeout: 30000 });
    const disclosure = page.locator('.map-toolbar summary');
    await disclosure.focus();
    await disclosure.press('Enter');
    await expect(page.getByRole('button', { name: 'Layers', exact: true })).toBeHidden();
    await expect(disclosure).toBeFocused();
    await disclosure.press('Enter');
    await expect(page.getByRole('button', { name: 'Layers', exact: true })).toBeVisible();
    const toggle = page.getByRole('button', { name: 'Legend', exact: true });
    if (await toggle.getAttribute('aria-pressed') === 'false') await toggle.click();
    const legend = await page.locator('.map-legend').boundingBox();
    const map = await page.locator('.resident-map').boundingBox();
    const toolbar = await page.locator('.map-toolbar').boundingBox();
    if (viewport.width > 1200) {
      expect(legend.x).toBeGreaterThan(toolbar.x + toolbar.width);
      const dock = await page.locator('.map-bottom-controls').boundingBox();
      expect(Math.abs(legend.y + legend.height / 2 - dock.y - dock.height / 2)).toBeLessThan(12);
    } else {
      expect(legend.y + legend.height).toBeLessThanOrEqual(toolbar.y);
    }
    const credits = await page.locator('.maplibregl-ctrl-attrib').boundingBox();
    expect(credits.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
    expect(Math.abs(credits.x - toolbar.x)).toBeLessThan(16);
    expect(await page.locator('.map-legend').evaluate(element => element.scrollHeight <= element.clientHeight)).toBe(true);
    expect(legend.height).toBeGreaterThanOrEqual(90);
    expect(legend.y).toBeGreaterThanOrEqual(map.y);
    expect(legend.y + legend.height).toBeLessThanOrEqual(map.y + map.height);
    expect(legend.x).toBeGreaterThanOrEqual(map.x);
    expect(legend.x + legend.width).toBeLessThanOrEqual(map.x + map.width);
    for (const control of await page.locator('.map-toolbar, .map-zoom-controls, .map-layer-panel, .maplibregl-ctrl-attrib').all()) {
      const bounds = await control.boundingBox();
      if (!bounds) continue;
      const overlaps = legend.x < bounds.x + bounds.width && legend.x + legend.width > bounds.x && legend.y < bounds.y + bounds.height && legend.y + legend.height > bounds.y;
      expect(overlaps, await control.getAttribute('class')).toBe(false);
    }
    await page.screenshot({ path: `.impeccable/review/map-legend-${viewport.width}.png` });
  });
}

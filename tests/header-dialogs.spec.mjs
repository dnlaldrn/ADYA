import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';

test.beforeEach(async ({ page }) => { await installBasemapFixture(page); });

for (const [button, title] of [['Contact', 'Contact'], ['LPA alerts', 'LPA email alerts']]) {
  test(`${button} dialog opens centered`, async ({ page }) => {
    await page.goto('/?demo');
    await page.getByRole('button', { name: button, exact: true }).click();
    const box = await page.getByRole('dialog', { name: title }).boundingBox();
    const { width, height } = page.viewportSize();
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThanOrEqual(1);
  });
}

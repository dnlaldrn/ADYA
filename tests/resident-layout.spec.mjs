import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';

for (const viewport of [{ width: 1440, height: 600 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
  test(`resident stays inside ${viewport.width}x${viewport.height} with accessible panel content`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installBasemapFixture(page);
    await page.goto('/?demo');
    const panel = page.getByRole('complementary', { name: 'Resident assessment' });
    await expect(panel).toBeVisible({ timeout: 20000 });
    await page.getByRole('button', { name: 'Zoom in', exact: true }).waitFor({ timeout: 20000 });
    await page.screenshot({ path: `test-results/resident-${viewport.width}-after.png`, fullPage: true });
    const assertViewport = async () => {
      expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))).toEqual(viewport);
      expect(await page.locator('.resident-header').evaluate(el => el.getBoundingClientRect().top)).toBe(0);
    };
    await assertViewport();
    if (viewport.width <= 760) {
      const legend = page.getByRole('button', { name: 'Legend', exact: true });
      await legend.click();
      await expect(legend).toHaveAttribute('aria-pressed', 'true');
      await legend.click();
      await expect(legend).toHaveAttribute('aria-pressed', 'false');
    }
    await page.getByRole('button', { name: /Ask Scout/ }).click();
    await page.getByLabel('Ask Scout a question').fill('Explain my flood result');
    await assertViewport();
    await page.getByRole('button', { name: 'Hide assessment', exact: true }).click();
    await expect(panel).toBeHidden();
    await assertViewport();
    await page.getByRole('button', { name: 'Show assessment', exact: true }).click();
    await expect(page.getByLabel('Ask Scout a question')).toHaveValue('Explain my flood result');
    await assertViewport();
  });
}

test('long locations fit the real resident shell without the private demo notice', async ({ page }) => {
  test.setTimeout(60000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const label = 'Barangay with a long location name, Batangas City, Batangas Province, Calabarzon, Philippines';
  const manifest = syntheticManifest();
  manifest.hazards[0].scenarios[0].sourceRecords[0].usage = 'demo';
  await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '0.5', lon: '0.5', display_name: label }] }));
  await page.route('**/api/hazard-releases/current', route => route.fulfill({ json: manifest }));
  await page.route('**/api/assessments', route => route.fulfill({ json: syntheticAssessment() }));
  await page.route('https://tiles.openfreemap.org/**', route => route.abort());
  await page.goto('/');
  await page.getByLabel('Your location').fill('Batangas');
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Resident assessment' })).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.private-demo-notice')).toHaveCount(0);
  for (const viewport of [{ width: 1440, height: 600 }, { width: 768, height: 600 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport);
    expect(await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))).toEqual(viewport);
    await expect(page.getByRole('button', { name: 'Filipino', exact: true })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Check another location', exact: true })).toBeInViewport();
    await expect(page.locator('.header-location strong')).toHaveAttribute('title', label);
    await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
    const panel = page.getByRole('complementary', { name: 'Resident assessment' });
    await panel.focus();
    await page.keyboard.press('End');
    await expect.poll(() => panel.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.getByRole('button', { name: 'Back to assessment', exact: true }).click();
  }
});

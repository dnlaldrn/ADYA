import { test, expect } from '@playwright/test';
import { installBasemapFixture, installArchiveFixture } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';
import { selectHeaderLanguage } from './helpers/header.mjs';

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
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    if (await menu.isVisible()) await menu.click();
    await expect(page.getByRole('button', { name: 'Filipino', exact: true })).toBeInViewport();
    if (await menu.isVisible()) await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Check another location', exact: true })).toBeInViewport();
    await expect(page.locator('.header-location strong')).toHaveAttribute('title', label);
    await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
    const panel = page.getByRole('complementary', { name: 'Resident assessment' });
    await panel.focus();
    await page.keyboard.press('End');
    await expect.poll(() => panel.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const details = page.getByRole('button', { name: 'Details: Flood', exact: true });
    await expect(details).toHaveAttribute('aria-expanded', 'true');
    await details.click();
    await expect(details).toHaveAttribute('aria-expanded', 'false');
  }
});

async function enterResident(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installBasemapFixture(page);
  const manifest = syntheticManifest();
  await installArchiveFixture(page, manifest);
  await page.route('**/api/hazard-releases/current', route => route.fulfill({ json: manifest }));
  await page.route('**/api/assessments', route => route.fulfill({ json: syntheticAssessment() }));
  await page.route('**/api/live/**', route => route.fulfill({ status: 503, body: '' }));
  await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '0.5', lon: '0.5', display_name: 'Batangas City, Batangas, Philippines' }] }));
  await page.goto('/');
  await page.getByLabel('Your location').fill('Batangas');
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toBeVisible();
}

async function expectReachable(control) {
  await expect(control).toBeInViewport({ ratio: 1 });
  await expect.poll(() => control.evaluate(element => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return hit === element || element.contains(hit);
  })).toBe(true);
}

test('development exposes offline status without claiming the area is ready', async ({ page }) => {
  await enterResident(page);
  const status = page.locator('.resident-header .offline-status');
  await expect(status).toBeVisible();
  await expect(status).toHaveAttribute('data-tone', 'muted');
  await expect(status.getByRole('status')).toContainText('development');
  await expect(status.locator('.offline-status-icon')).toHaveText('○');
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(viewport);
    await expectReachable(status.locator('summary'));
    await page.screenshot({ path: `.impeccable/review/offline-development-${viewport.width}.png`, fullPage: true });
    await status.locator('summary').click();
    await expect(status.locator('.offline-status-menu')).toContainText('Offline saving is unavailable in development');
    await expect(status.locator('.offline-status-menu')).toBeVisible();
    await status.locator('summary').click();
  }
});

async function expectTouchTarget(control) {
  const box = await control.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
}

test('compact header keeps two rows with usable menu, language, hotlines and offline details', async ({ page }) => {
  await enterResident(page);
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  const popover = page.locator('#header-menu');
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 760, height: 600 }]) {
    await page.setViewportSize(viewport);
    expect((await page.locator('.resident-header').boundingBox()).height).toBeLessThanOrEqual(116);
    await expectReachable(page.getByRole('button', { name: 'Hotlines', exact: true }));
    await expectReachable(menu);
    await expectTouchTarget(menu);
    await expect(page.getByRole('button', { name: 'English', exact: true })).toHaveCount(0);
    await menu.focus();
    await page.keyboard.press('Enter');
    await expect(popover).toBeVisible();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await expect(popover.getByRole('button', { name: 'About', exact: true })).toBeFocused();
    await page.screenshot({ path: `.impeccable/review/compact-menu-${viewport.width}.png`, fullPage: true });
    for (const name of ['About', 'Contact', 'English', 'Filipino']) {
      const button = popover.getByRole('button', { name, exact: true });
      await expectReachable(button);
      await expectTouchTarget(button);
    }
    await popover.getByRole('button', { name: 'About', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'About', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await selectHeaderLanguage(page, 'Filipino');
    await expect(popover).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    await expectReachable(page.getByRole('button', { name: 'Mga hotline', exact: true }));
    await selectHeaderLanguage(page, 'English');
    await menu.click();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await menu.click();
    await page.mouse.click(5, viewport.height - 5);
    await expect(popover).toBeHidden();
    const offline = page.locator('.offline-status > summary');
    await expectTouchTarget(offline);
    await offline.click();
    await expect(page.locator('.offline-status-menu')).toBeVisible();
    await expect(page.locator('.offline-status-menu')).toContainText('Offline saving is unavailable in development');
    await page.screenshot({ path: `.impeccable/review/compact-offline-${viewport.width}.png`, fullPage: true });
    await offline.click();
    await page.screenshot({ path: `.impeccable/review/compact-header-${viewport.width}.png`, fullPage: true });
  }
  await menu.click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(popover).toBeHidden();
  await expect(menu).toBeHidden();
  for (const name of ['About', 'Contact', 'Hotlines', 'English', 'Filipino']) {
    await expectReachable(page.getByRole('button', { name, exact: true }));
  }
});

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`phone controls stay reachable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await enterResident(page);
    const facilities = page.locator('.map-facilities-caption');
    await expect(facilities).toHaveJSProperty('open', false);
    const controls = [
      ...['Zoom in', 'Zoom out', 'Tilt map', 'Layers', 'Satellite', 'Recenter', 'Drop pin', 'Hotlines', 'Menu'].map(name => page.getByRole('button', { name, exact: true })),
      facilities.locator('summary'),
      page.locator('.offline-status > summary'),
    ];
    for (const control of controls) {
      await expectReachable(control);
      await expectTouchTarget(control);
    }
    await facilities.locator('summary').click();
    await expect(facilities).toHaveJSProperty('open', true);
    await expectReachable(page.getByRole('button', { name: 'Zoom in', exact: true }));
    await facilities.locator('summary').click();

    await page.getByRole('button', { name: 'Layers', exact: true }).click();
    const layers = page.locator('.map-layer-panel');
    expect((await layers.boundingBox()).height).toBeGreaterThan(160);
    await expectReachable(page.getByRole('button', { name: 'Zoom in', exact: true }));
    for (const label of await layers.locator('label').all()) await expectTouchTarget(label);
    const last = layers.getByLabel('Batangas pilot boundary', { exact: true });
    await last.uncheck();
    await expect(last).not.toBeChecked();
    await expectReachable(layers.locator('.layer-heading'));
    await page.getByRole('button', { name: 'Layers', exact: true }).click();
    await expect(layers).toHaveCount(0);

    await page.getByRole('button', { name: 'Check another location', exact: true }).click();
    for (const name of ['Search', 'Clear search']) await expectTouchTarget(page.getByRole('button', { name, exact: true }));
    await page.keyboard.press('Escape');
    const weather = page.getByRole('button', { name: "Today's weather", exact: true });
    await weather.scrollIntoViewIfNeeded();
    await expectTouchTarget(weather);
    const hazard = page.getByRole('button', { name: 'Details: Flood', exact: true });
    await hazard.scrollIntoViewIfNeeded();
    await expectTouchTarget(hazard);
    await page.getByRole('button', { name: /Ask Scout/ }).click();
    const question = page.getByLabel('Ask Scout a question');
    await question.fill('Keep this draft');
    await expectTouchTarget(page.getByRole('button', { name: 'Send question', exact: true }));
    await expect(question).toHaveCSS('font-size', '16px');
    await page.getByRole('button', { name: 'Hide assessment', exact: true }).click();
    await page.getByRole('button', { name: 'Show assessment', exact: true }).click();
    await expect(question).toHaveValue('Keep this draft');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  });
}

test('tablet and landscape headers clear the sheet and keep every map action reachable', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await enterResident(page);
  for (const viewport of [{ width: 768, height: 1024 }, { width: 844, height: 390 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(viewport);
    for (const language of ['English', 'Filipino']) {
      await selectHeaderLanguage(page, language);
      const header = await page.locator('.resident-header').boundingBox();
      const title = page.locator('.panel-place');
      const titleBox = await title.boundingBox();
      expect(titleBox.y).toBeGreaterThanOrEqual(header.y + header.height);
      await expectReachable(title);
      for (const name of ['Zoom in', 'Zoom out', 'Tilt map', 'Layers', 'Satellite', 'Recenter', language === 'English' ? 'Drop pin' : 'Maglagay ng pin']) {
        await expectReachable(page.getByRole('button', { name, exact: true }));
      }
    }
  }
});

test('live status is visible on phones without scrolling the map', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await enterResident(page);
  await page.getByRole('button', { name: 'Live weather', exact: true }).click();
  const status = page.locator('.live-controls .live-status-unavailable');
  await expect(status).toBeVisible();
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await expectReachable(status);
    await selectHeaderLanguage(page, 'Filipino');
    await expectReachable(status);
    await selectHeaderLanguage(page, 'English');
    await expect(page.locator('.live-clouds')).toHaveJSProperty('scrollTop', 0);
    await expect(page.locator('.live-controls')).toHaveJSProperty('scrollTop', 0);
  }
});

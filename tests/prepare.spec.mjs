import { test, expect } from '@playwright/test';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';
import { installBasemapFixture, installArchiveFixture } from './helpers/map-fixtures.mjs';
import { syntheticGuideCatalog } from './helpers/prepare-fixtures.mjs';
import approvedCatalog from '../data/preparedness/guides.json' with { type: 'json' };

const pin = { latitude: 13.94187, longitude: 121.16349 };
async function enter(page, { state = 'available', demo = false, content = true } = {}) {
  const release = syntheticManifest();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installBasemapFixture(page);
  await installArchiveFixture(page, release);
  await page.addInitScript(point => Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition(success) { success({ coords: point }); } } }), pin);
  await page.route('https://photon.komoot.io/**', route => route.fulfill({ json: { features: [] } }));
  await page.route('https://nominatim.openstreetmap.org/reverse?**', route => route.fulfill({ json: { display_name: 'Synthetic test point' } }));
  await page.route('**/api/health', route => route.fulfill({ json: { ok: true } }));
  await page.route('**/api/live/**', route => route.fulfill({ json: { status: 'unavailable', data: null } }));
  await page.route('**/api/hazard-releases/current', route => route.fulfill({ json: release }));
  await page.route('**/api/assessments', route => {
    if (state === 'error') return route.fulfill({ status: 503, json: { error: { code: 'service_unavailable', retryable: true } } });
    const { latitude, longitude } = route.request().postDataJSON();
    const assessment = syntheticAssessment({ point: { latitude, longitude } });
    if (state !== 'available') for (const hazard of assessment.hazards) Object.assign(hazard.results[0], { state: 'unavailable', classification: null, reason: state });
    return route.fulfill({ json: assessment });
  });
  await page.goto(demo ? '/?demo' : '/');
  if (!demo) await page.getByRole('button', { name: 'Use my location', exact: true }).click();
  await expect(page.locator('.prepare-action')).toBeVisible({ timeout: 60000 });
  if (!demo && state === 'available') await expect(page.locator('[data-hazard-id="flood"]')).toHaveAttribute('data-state', 'available');
  if (content) await page.evaluate(async catalog => {
    const { guideCatalog } = await import('/src/resident/prepare.js');
    Object.assign(guideCatalog, catalog);
  }, syntheticGuideCatalog());
  return release;
}

test('ordinary entry reads instructions and source links with heading and Back focus', async ({ page }) => {
  await enter(page);
  await page.locator('.prepare-action').click();
  const reader = page.locator('.prepare-view');
  await expect(reader.getByRole('heading', { name: 'Prepare', exact: true })).toBeFocused();
  await expect(reader.locator('.prepare-suggestions button')).toHaveCount(3);
  for (const language of ['en', 'fil']) {
    await page.getByRole('button', { name: language === 'en' ? 'English' : 'Filipino', exact: true }).click();
    for (const hazardId of ['flood', 'landslide', 'surge']) for (const phase of ['prepare', 'worsening', 'during', 'after']) {
      await reader.locator('#prepare-hazard').selectOption(hazardId);
      await reader.locator('#prepare-phase').selectOption(phase);
      await expect(reader.locator('.prepare-steps li')).toHaveCount(3);
      await expect(reader.locator('.prepare-steps')).toContainText(`Synthetic ${hazardId} ${phase} ${language} step 1.`);
      await expect(reader.locator('.prepare-metadata, .prepare-references, .prepare-version')).toHaveCount(0);
      await expect(reader.locator('time')).toHaveCount(0);
      await expect(reader).not.toContainText(language === 'fil' ? 'Salin ng ADYA' : 'ADYA summary');
    }
  }
  await expect(reader.getByRole('link', { name: /Synthetic test agency.*Synthetic test document/ }).last()).toHaveAttribute('target', '_blank');
  await expect(reader).not.toContainText('Kailangan ng koneksyon');
  await page.getByRole('button', { name: 'Bumalik sa assessment', exact: true }).click();
  await expect(page.locator('.prepare-action')).toBeFocused();
});

test('language keeps selection and suggested buttons start at Prepare now', async ({ page }) => {
  await enter(page);
  await page.locator('.prepare-action').click();
  await page.locator('#prepare-hazard').selectOption('surge');
  await page.locator('#prepare-phase').selectOption('after');
  await page.getByRole('button', { name: 'Filipino', exact: true }).click();
  await expect(page.locator('#prepare-hazard')).toHaveValue('surge');
  await expect(page.locator('#prepare-phase')).toHaveValue('after');
  await page.locator('.prepare-suggestions button').nth(1).click();
  await expect(page.locator('#prepare-hazard')).toHaveValue('landslide');
  await expect(page.locator('#prepare-phase')).toHaveValue('prepare');
});

test('Back restores Prepare focus inside the visible panel scrollport', async ({ page }) => {
  await enter(page);
  await page.locator('.assessment-panel').evaluate(panel => { panel.style.maxHeight = '500px'; });
  await page.locator('.prepare-action').click();
  await page.getByRole('button', { name: 'Back to assessment', exact: true }).click();
  await expect(page.locator('.prepare-action')).toBeFocused();
  await expect(page.locator('.prepare-action')).toBeInViewport({ ratio: 1 });
});

for (const state of ['error', 'outside_pilot', 'coverage_unverified', 'ambiguous_overlap']) {
  test(`generic browsing remains available for ${state}`, async ({ page }) => {
    await enter(page, { state });
    await expect(page.locator('[data-hazard-id="flood"]')).toHaveAttribute('data-state', 'unavailable');
    await page.locator('.prepare-action').click();
    await expect(page.locator('.prepare-suggestions button')).toHaveCount(0);
    await expect(page.locator('#prepare-hazard option')).toHaveCount(3);
    await page.locator('#prepare-hazard').selectOption('surge');
    await expect(page.locator('.prepare-steps')).toContainText('Synthetic surge prepare en');
  });
}

test('empty catalog and missing Filipino translation have exact unavailable states', async ({ page }) => {
  await enter(page, { content: false });
  await page.evaluate(async () => {
    const { guideCatalog } = await import('/src/resident/prepare.js');
    guideCatalog.guides = [];
    guideCatalog.sources = [];
  });
  await page.locator('.prepare-action').click();
  await expect(page.locator('.prepare-unavailable')).toContainText('Reviewed guidance is not yet available');
  await expect(page.locator('.prepare-view a')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to assessment', exact: true }).click();
  await page.evaluate(async catalog => {
    const { guideCatalog } = await import('/src/resident/prepare.js');
    Object.assign(guideCatalog, { ...catalog, guides: catalog.guides.filter(guide => guide.language === 'en') });
  }, syntheticGuideCatalog());
  await page.locator('.prepare-action').click();
  await expect(page.locator('.prepare-steps')).toContainText('Synthetic flood prepare en');
  await page.getByRole('button', { name: 'Filipino', exact: true }).click();
  await expect(page.locator('.prepare-unavailable')).toContainText('Wala pang nasuring gabay');
  await expect(page.locator('.prepare-steps')).toHaveCount(0);
  await expect(page.locator('#prepare-phase option')).toHaveCount(4);
});

test('approved instructions are readable inside the app with their source links', async ({ page }) => {
  await enter(page, { content: false });
  const externalRequests = [];
  page.on('request', request => {
    if (/pagasa\.dost\.gov\.ph|phivolcs\.dost\.gov\.ph/.test(request.url())) externalRequests.push(request.url());
  });
  await page.locator('.prepare-action').click();
  expect(approvedCatalog.guides.length).toBe(24);
  for (const language of ['en', 'fil']) {
    await page.getByRole('button', { name: language === 'en' ? 'English' : 'Filipino', exact: true }).click();
    for (const guide of approvedCatalog.guides.filter(item => item.language === language)) {
      await page.locator('#prepare-hazard').selectOption(guide.hazardId);
      await page.locator('#prepare-phase').selectOption(guide.phase);
      const steps = page.locator('.prepare-steps li');
      await expect(steps).toHaveCount(guide.steps.length);
      for (const [index, step] of guide.steps.entries()) {
        await expect(steps.nth(index).locator('.prepare-step-title')).toHaveText(step.text);
        await expect(steps.nth(index).locator('.prepare-step-detail')).toHaveText(step.detail);
        await expect(steps.nth(index).locator('.prepare-step-icon svg')).toHaveCount(1);
        await expect(steps.nth(index).getByRole('link')).toHaveCount(0);
      }
      const sourceUrls = [...new Set(guide.steps.flatMap(step => step.sourceIds).map(id => approvedCatalog.sources.find(source => source.id === id).url))];
      const sourceLinks = page.locator('.prepare-guide-sources a');
      await expect(sourceLinks).toHaveCount(sourceUrls.length);
      expect(await sourceLinks.evaluateAll(links => links.map(link => link.href))).toEqual(sourceUrls);
      await expect(page.locator('.prepare-view > :last-child')).toHaveClass('prepare-guide-sources');
      await expect(page.locator('.prepare-unavailable')).toHaveCount(0);
    }
  }
  expect(externalRequests).toEqual([]);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('#prepare-phase').focus();
    expect(await page.locator('.prepare-view').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: `test-results/prepare-detailed-${width}.png`, fullPage: true });
  }
});

test('shared demo reader keeps demonstration context and generic selection', async ({ page }) => {
  await enter(page, { demo: true });
  await page.locator('.prepare-action').click();
  await expect(page.locator('.demo-banner')).toBeVisible();
  await expect(page.locator('.prepare-suggestions button')).toHaveCount(0);
  await page.locator('#prepare-hazard').selectOption('landslide');
  await page.locator('#prepare-phase').selectOption('during');
  await expect(page.locator('.prepare-steps')).toContainText('Synthetic landslide during en');
});

test('refresh removes stale suggestions, preserves selections and rejects mismatched context', async ({ page }) => {
  const release = await enter(page);
  await page.evaluate(async ({ release, pin }) => {
    const { default: React } = await import('/node_modules/.vite/deps/react.js');
    const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
    const { default: AssessmentPanel } = await import('/src/resident/AssessmentPanel.jsx');
    document.getElementById('root').remove();
    const host = document.createElement('div');
    host.className = 'resident-app';
    document.body.append(host);
    const root = ReactDOM.createRoot(host);
    window.prepareSession = { phase: 'ready', error: null, release, assessment: null };
    window.updatePrepare = change => {
      window.prepareSession = { ...window.prepareSession, ...change };
      root.render(React.createElement(AssessmentPanel, { location: { ...pin, label: 'Synthetic point' }, language: 'en', session: window.prepareSession, warnings: { envelope: null, loading: false, now: Date.now(), groups: [] }, onLive() {} }));
    };
  }, { release, pin });
  const assessment = syntheticAssessment();
  await page.evaluate(assessment => window.updatePrepare({ assessment }), assessment);
  await page.locator('.prepare-action').click();
  await expect(page.locator('.prepare-suggestions button')).toHaveCount(3);
  await page.locator('#prepare-hazard').selectOption('surge');
  await page.locator('#prepare-phase').selectOption('after');
  await page.evaluate(() => window.updatePrepare({ phase: 'loading_assessment' }));
  await expect(page.locator('.prepare-suggestions button')).toHaveCount(0);
  await expect(page.locator('#prepare-hazard')).toHaveValue('surge');
  await expect(page.locator('#prepare-phase')).toHaveValue('after');
  await page.evaluate(() => window.updatePrepare({ phase: 'ready', error: { code: 'refresh_failed' } }));
  await expect(page.locator('.prepare-suggestions button')).toHaveCount(0);
  await page.evaluate(() => window.updatePrepare({ error: null, release: { ...window.prepareSession.release, releaseId: 'different' } }));
  await expect(page.locator('.prepare-suggestions button')).toHaveCount(0);
  await page.evaluate(release => window.updatePrepare({ release }), release);
  await expect(page.locator('.prepare-suggestions button')).toHaveCount(3);
  await expect(page.locator('#prepare-phase')).toHaveValue('after');
});

test('a held parent refresh updates suggestions without resetting the open guide', async ({ page }) => {
  await enter(page);
  const assessment = syntheticAssessment({ point: pin });
  await page.evaluate(async pin => {
    const { default: React } = await import('/node_modules/.vite/deps/react.js');
    const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
    const { default: AssessmentPanel } = await import('/src/resident/AssessmentPanel.jsx');
    const { useHazardAssessment } = await import('/src/resident/useHazardAssessment.js');
    document.getElementById('root').remove();
    const host = document.createElement('div');
    host.className = 'resident-app';
    document.body.append(host);
    const root = ReactDOM.createRoot(host);
    function Harness() {
      const { session, refresh } = useHazardAssessment({ lat: pin.latitude, lon: pin.longitude });
      window.refreshPrepare = refresh;
      return React.createElement(AssessmentPanel, {
        location: { ...pin, label: 'Synthetic point' }, language: 'en', session,
        warnings: { envelope: null, loading: false, now: Date.now(), groups: [] }, onLive() {},
      });
    }
    root.render(React.createElement(Harness));
  }, pin);
  await expect(page.locator('[data-hazard-id="flood"]')).toHaveAttribute('data-state', 'available');
  let finishRefresh;
  const waiting = new Promise(resolve => { finishRefresh = resolve; });
  let refreshRequests = 0;
  await page.route('**/api/assessments', async route => {
    refreshRequests++;
    await waiting;
    assessment.hazards[0].results[0].classification = 'Synthetic B';
    return route.fulfill({ json: assessment });
  });
  await page.locator('.prepare-action').click();
  await page.evaluate(() => { window.refreshPrepare(); });
  await expect.poll(() => refreshRequests).toBe(1);
  await expect(page.locator('.prepare-suggestions button')).toHaveCount(0);
  await page.locator('#prepare-hazard').selectOption('landslide');
  await page.locator('#prepare-phase').selectOption('after');
  finishRefresh();
  await expect(page.locator('.prepare-suggestions button').first()).toContainText('Synthetic B');
  await expect(page.locator('#prepare-hazard')).toHaveValue('landslide');
  await expect(page.locator('#prepare-phase')).toHaveValue('after');
});

test('reader controls remain readable and keyboard accessible at narrow and wide widths', async ({ page }) => {
  await enter(page);
  await page.locator('.prepare-action').focus();
  await page.keyboard.press('Enter');
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    if (width === 390) await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('button', { name: 'Filipino', exact: true }).click();
    await page.locator('#prepare-phase').selectOption('worsening');
    for (const selector of ['#prepare-hazard', '#prepare-phase', '.prepare-suggestions button']) {
      const controls = await page.locator(selector).all();
      for (const control of controls) expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('#prepare-phase').focus();
    await expect(page.locator('#prepare-phase')).toBeFocused();
    await page.screenshot({ path: `test-results/prepare-${width}.png`, fullPage: true });
  }
  await page.evaluate(() => { document.body.style.zoom = '2'; });
  expect(await page.locator('.prepare-view').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/prepare-200-percent.png', fullPage: true });
});

for (const kind of ['hotline', 'hazard']) {
  test(`a delayed offline forecast cannot replace a newer ${kind} reply`, async ({ page }) => {
    await enter(page);
    await page.getByRole('button', { name: /Ask Scout/ }).click();
    await page.evaluate(async () => {
      const { offlineStore } = await import('/src/offline/offlineStore.js');
      offlineStore.get = () => new Promise(resolve => { window.finishSaved = resolve; });
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    });
    const input = page.getByLabel('Ask Scout a question');
    await input.fill('Will it rain tomorrow?');
    await page.getByRole('button', { name: 'Send question', exact: true }).click();
    await expect.poll(() => page.evaluate(() => typeof window.finishSaved)).toBe('function');
    await input.fill(kind === 'hotline' ? 'What is the emergency hotline?' : 'What is my flood level?');
    await page.getByRole('button', { name: 'Send question', exact: true }).click();
    const reply = page.getByRole('log');
    await expect(reply).toContainText(kind === 'hotline' ? '911' : 'Synthetic A');
    const expected = await reply.innerText();
    await page.evaluate(async () => {
      window.finishSaved(null);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await expect(reply).toHaveText(expected, { useInnerText: true });
    await expect(page.getByRole('button', { name: 'Open saved weather and warnings', exact: true })).toHaveCount(0);
    if (kind === 'hotline') await expect(page.locator('.scout-hotlines a').first()).toHaveAttribute('href', /^tel:/);
  });
}

import { test, expect } from '@playwright/test';
import { syntheticArchive, syntheticBuildingTile } from './helpers/map-fixtures.mjs';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';
import { flatScenarios } from '../shared/hazard-contract.mjs';

// Runs against the production build (vite preview): only builds register the service worker.
// Routes are installed on the context so requests made by the service worker are fulfilled too.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pin = { lat: 13.94187, lon: 121.16349 };
const days = Array.from({ length: 14 }, (_, i) => ({ date: new Date(Date.now() + (i * 24 + 8) * 3600e3).toISOString().slice(0, 10), ...(i === 1 ? { condition: 'Thunderstorm', code: 95 } : { condition: 'Moderate rain', code: 63 }), tempMax: 30, tempMin: 23, rainMm: 4, rainChance: 80, windMax: 15 }));
const source = { agency: 'Open-Meteo', dataset: 'Open-Meteo 14-day forecast', url: 'https://open-meteo.com/', license: 'CC BY 4.0' };
const times = ['2026-10-27T05:20:00Z', '2026-10-27T05:30:00Z'];

async function install(context, { manifest = syntheticManifest(), assessment = syntheticAssessment() } = {}) {
  for (const product of [...flatScenarios(manifest.hazards).flatMap(h => h.products), manifest.pilotBoundary.product]) {
    product.minzoom = 0; product.maxzoom = 0;
    const bytes = syntheticArchive(product.sourceLayer, { displayClass: 'Synthetic A', componentId: product.componentId, sourceFeatureId: 'Synthetic feature', code: 'A' });
    await context.route(`**${product.url}*`, route => {
      const match = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '');
      if (!match) return route.fulfill({ body: bytes, contentType: 'application/octet-stream' });
      const start = Number(match[1]), end = Math.min(Number(match[2] || bytes.length - 1), bytes.length - 1);
      return route.fulfill({ status: 206, body: bytes.subarray(start, end + 1), contentType: 'application/octet-stream', headers: { 'Content-Range': `bytes ${start}-${end}/${bytes.length}`, 'Accept-Ranges': 'bytes' } });
    });
  }
  await context.route('**/api/health', route => route.fulfill({ json: { ok: true } }));
  await context.route('**/api/hazard-releases/current', route => route.fulfill({ json: manifest }));
  await context.route('**/api/assessments', async route => {
    const body = route.request().postDataJSON();
    return route.fulfill({ json: { ...assessment, point: { latitude: body.latitude, longitude: body.longitude } } });
  });
  await context.route('**/api/live/satellite', route => route.fulfill({ json: { feed: 'satellite', kind: 'imagery', source: { ...source, agency: 'NASA GIBS / JMA' }, issuedAt: times[1], fetchedAt: new Date().toISOString(), status: 'ok', data: { times, tiles: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/H/default/{time}/L6/{z}/{y}/{x}.png', maxzoom: 6 } } }));
  await context.route('**/api/live/rainfall?**', route => route.fulfill({ json: { feed: 'rainfall', kind: 'observed', source: { ...source, agency: 'NASA GPM / GIBS' }, issuedAt: times[1], fetchedAt: new Date().toISOString(), status: 'ok', data: { times: [times[1]], tiles: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/I/default/{time}/L6/{z}/{y}/{x}.png', maxzoom: 6, legend: 'https://gibs.earthdata.nasa.gov/legends/GPM_Precipitation_Rate_H.svg', point: { area: { lat2: 13.94, lon2: 121.16 }, state: 'rain', min: 2.5119, max: 2.6607, time: times[1] } } } }));
  await context.route('**/api/live/warnings', route => route.fulfill({ json: { feed: 'warnings', kind: 'official-warning', source: { ...source, agency: 'PAGASA-DOST', license: 'CC BY 4.0' }, issuedAt: new Date().toISOString(), fetchedAt: new Date().toISOString(), status: 'ok', data: { incomplete: 0, alerts: [{ identifier: 'tcw-1', sent: new Date().toISOString(), status: 'Actual', msgType: 'Alert', references: [], event: 'Tropical Cyclone Warning', headline: 'Signal #2', description: 'Test', instruction: null, urgency: 'Expected', severity: 'Moderate', certainty: 'Likely', responseType: 'Prepare', expires: new Date(Date.now() + 6 * 3600e3).toISOString(), signal: 2, web: null, ended: false, url: 'https://publicalert.pagasa.dost.gov.ph/output/wcp/t.cap', areas: [{ description: 'Batangas', codes: ['041000000'], polygons: [] }] }] } } }));
  await context.route('**/api/live/forecast?**', route => route.fulfill({ json: { feed: 'forecast', kind: 'forecast', source, issuedAt: new Date().toISOString(), fetchedAt: new Date().toISOString(), status: 'ok', data: { timezone: 'Asia/Manila', days } } }));
  await context.route('https://tiles.openfreemap.org/styles/liberty', route => route.fulfill({ json: { version: 8, sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } }, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e4e9ec' } }, { id: 'building', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', paint: { 'fill-color': '#d1d8dd' } }] } }));
  await context.route('https://tiles.openfreemap.org/planet', route => route.fulfill({ json: { tiles: ['https://tiles.openfreemap.org/planet/t/{z}/{x}/{y}.pbf'], maxzoom: 14 } }));
  await context.route('https://tiles.openfreemap.org/planet/t/**', route => route.fulfill({ body: syntheticBuildingTile, contentType: 'application/x-protobuf' }));
  await context.route('https://tiles.maps.eox.at/**', route => route.fulfill({ body: png, contentType: 'image/png' }));
  await context.route('https://gibs.earthdata.nasa.gov/**', route => route.fulfill({ body: png, contentType: 'image/png' }));
  await context.route('https://tiles.mapterhorn.com/**', route => route.abort());
  await context.route('https://overpass-api.de/**', route => route.fulfill({ json: { elements: [] } }));
  // Answers after the assessment settles, as a slow real lookup would; the saved area must still get the town.
  await context.route('https://photon.komoot.io/**', async route => { await new Promise(resolve => setTimeout(resolve, 3000)); return route.fulfill({ json: { features: [{ properties: { countrycode: 'PH', state: 'Batangas', city: 'Lipa City', name: 'Lipa' } }] } }); });
  await context.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: String(pin.lat), lon: String(pin.lon), display_name: 'Lipa City, Batangas, Philippines' }] }));
}

// Records whether the globe or its loading skeleton was put on the page since the last load.
async function watchGlobe(page) {
  await page.addInitScript(() => {
    window.__seen = [];
    new MutationObserver(() => {
      for (const selector of ['.earth-hero', '.earth-skeleton'])
        if (!window.__seen.includes(selector) && document.querySelector(selector)) window.__seen.push(selector);
    }).observe(document, { childList: true, subtree: true });
  });
}
const seen = page => page.evaluate(() => window.__seen);

async function selectPlace(page) {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByLabel('Your location').fill('Lipa City');
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tilt map', exact: true })).toBeVisible({ timeout: 60000 });
}

test('saved area works offline: app, hazard result, hazard map ranges, 14-day forecast, then delete', async ({ context, page }) => {
  test.setTimeout(120000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.on('console', message => { if (message.type() === 'warning' && message.text().includes('ADYA')) console.log(message.text()); });
  page.on('pageerror', error => console.log('pageerror', error.message));
  await install(context);
  await watchGlobe(page);
  await selectPlace(page);
  const status = page.locator('.offline-status summary');
  await expect(status).toContainText('Offline-ready · saved', { timeout: 60000 });
  const statusIcon = status.locator('.offline-status-icon');
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(viewport);
    await expect(status).toHaveCSS('color', 'rgb(17, 24, 39)');
    await expect(statusIcon).toHaveCSS('color', 'rgb(21, 128, 61)');
    await expect(statusIcon).toHaveText('●');
    await expect(statusIcon).toBeInViewport({ ratio: 1 });
    if (viewport.width <= 760) expect((await page.locator('.resident-header').boundingBox()).height).toBeLessThanOrEqual(116);
    await status.click();
    await expect(page.locator('.offline-status-menu')).toContainText('Offline-ready');
    await expect(page.locator('.offline-status-menu')).toBeInViewport({ ratio: 1 });
    await status.click();
    await page.screenshot({ path: `test-results/offline-ready-${viewport.width}.png`, fullPage: true });
  }

  const stored = await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('adya-offline', 1);
    open.onsuccess = () => { const get = open.result.transaction('bundle').objectStore('bundle').get('current'); get.onsuccess = () => resolve(JSON.stringify(get.result)); get.onerror = reject; };
    open.onerror = reject;
  }));
  expect(stored).not.toContain('Philippines');
  expect(JSON.parse(stored).pin).toEqual(pin);
  expect(JSON.parse(stored).area).toEqual({ lat2: 13.94, lon2: 121.16, placeName: 'Lipa City', batangas: true, municipalityId: 'lipa-city' });

  // Fixtures stay answerable under setOffline, so remove them: only the saved copy may answer now.
  await context.unrouteAll({ behavior: 'ignoreErrors' });
  await context.route('**/*', route => (new URL(route.request().url()).origin === new URL(page.url()).origin && !/\/(api|hazard-products)\//.test(route.request().url()) ? route.continue() : route.abort('internetdisconnected')));
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.offline-status summary')).toContainText('Offline · using copy from', { timeout: 30000 });
  expect(await seen(page), 'an offline refresh never shows the globe').toEqual([]);
  await expect(page.locator('.resident-pin')).toContainText('Lipa City');
  await expect(page.getByRole('button', { name: 'Retry assessment', exact: true })).toHaveCount(0);
  // Proof for the PMTiles risk: hazard tiles render from byte ranges the service worker saved.
  await page.getByLabel('Flood susceptibility', { exact: true }).check();
  await expect(page.locator('.resident-map')).toHaveAttribute('data-layer-state', 'available', { timeout: 30000 });

  await page.getByRole('button', { name: 'Live weather · 1 warning' }).click();
  await expect(page.locator('.live-warnings')).toHaveAttribute('data-status', 'offline');
  await expect(page.locator('.warning-status')).toContainText('newer ones may exist. Listen to radio/PAGASA.');
  await expect(page.locator('.live-warnings .warning-card').first()).toContainText('Signal No. 2');
  await page.getByRole('button', { name: '14-day forecast', exact: true }).click();
  await expect(page.locator('.live-forecast')).toHaveAttribute('data-status', 'offline');
  await expect(page.locator('.forecast-days li')).toHaveCount(14);
  await expect(page.getByText("you're offline").first()).toBeVisible();
  await expect(page.getByText(/Last image .+ · you're offline/)).toBeVisible();
  await expect(page.locator('.live-rain')).toHaveAttribute('data-status', 'offline');
  await expect(page.locator('.live-reading')).toContainText('2.5–2.7 mm/h');
  await page.getByLabel('Show rainfall on the map').check();
  await expect(page.getByRole('img', { name: /Rain rate colour key/ })).toBeVisible();
  expect(await page.getByRole('img', { name: /Rain rate colour key/ }).evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  await page.getByRole('button', { name: 'Back to map' }).click();
  await page.getByRole('button', { name: /Ask Scout/ }).first().click();
  await expect(page.locator('.scout-conversation [data-weather]')).toHaveAttribute('data-weather', 'plain');
  await page.getByLabel('Ask Scout a question').fill('Will it rain tomorrow?');
  await page.getByRole('button', { name: 'Send question' }).click();
  // No model offline: Scout answers from the saved forecast and the duck dresses for that day.
  await expect(page.getByRole('log', { name: "Scout's reply" })).toContainText(/Tomorrow (.+): Thunderstorm, 23–30 °C/);
  await expect(page.locator('.scout-conversation [data-weather]')).toHaveAttribute('data-weather', 'thunderstorm');
  await expect(page.locator('.scout-weather-caption')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open saved weather and warnings' }).click();
  await expect(page.locator('.live-forecast')).toHaveAttribute('data-status', 'offline');
  await page.getByRole('button', { name: 'Back to map' }).click();
  // Hotlines ship with the app: offline Scout lists the saved town's numbers as call links.
  await page.getByRole('button', { name: /Ask Scout/ }).first().click();
  await page.getByLabel('Ask Scout a question').fill('What is the hotline here?');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByRole('log', { name: "Scout's reply" })).toContainText('Hotlines for Lipa City, Batangas:');
  await expect(page.getByRole('log', { name: "Scout's reply" }).getByRole('link', { name: /^Call Lipa Rescue \/ CDRRMO/ }).first()).toHaveAttribute('href', /^tel:\+63/);
  await expect(page.locator('.scout-conversation [data-weather]')).toHaveAttribute('data-weather', 'phone');
  // Hazard levels come from the saved assessment, by code: same answer offline as online.
  await page.getByLabel('Ask Scout a question').fill('Is my area prone to flood, landslide or storm surge?');
  await page.getByRole('button', { name: 'Send question' }).click();
  const hazardLog = page.getByRole('log', { name: "Scout's reply" });
  await expect(hazardLog).toContainText('NOAH hazard maps at your pinned location:');
  for (const title of ['Flood:', 'Landslide susceptibility:', 'Storm surge:']) await expect(hazardLog).toContainText(title);
  await expect(hazardLog).toContainText('hazard level');
  await expect(hazardLog).toContainText('not a guarantee of safety');
  await expect(page.locator('.scout-conversation [data-weather]')).not.toHaveAttribute('data-weather', 'phone');

  await context.unrouteAll({ behavior: 'ignoreErrors' });
  await install(context);
  await context.setOffline(false);
  await expect(status).toContainText('Back online · updated', { timeout: 60000 });

  await status.click();
  await page.getByRole('button', { name: 'Delete offline data' }).click();
  await expect(status).toContainText('Not saved for offline yet');
  await expect(statusIcon).toHaveCSS('color', 'rgb(17, 24, 39)');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No offline copy yet' })).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole('link', { name: '911' }).first()).toBeVisible();
});

test('offline with nothing saved shows the empty state with hotlines', async ({ context, page }) => {
  await install(context);
  await watchGlobe(page);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No offline copy yet' })).toBeVisible({ timeout: 30000 });
  await expect(page.getByText('National Emergency Hotline')).toBeVisible();
  expect(await seen(page)).toEqual([]);
});

test('Wi-Fi without internet: the API check fails, so the app opens offline instead of the globe', async ({ context, page }) => {
  await install(context);
  await watchGlobe(page);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.route('**/api/health', route => route.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No offline copy yet' })).toBeVisible({ timeout: 30000 });
  expect(await seen(page)).not.toContain('.earth-hero');
});

test('losing the connection on the globe opens the offline view; the globe returns with the connection', async ({ context, page }) => {
  await install(context);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(page.getByLabel('Your location')).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByRole('heading', { name: 'No offline copy yet' })).toBeVisible({ timeout: 30000 });
  await context.setOffline(false);
  await expect(page.getByLabel('Your location')).toBeVisible({ timeout: 30000 });
});

test('Scout answers from the saved forecast when the chat server cannot be reached', async ({ context, page }) => {
  test.setTimeout(120000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await install(context);
  await selectPlace(page);
  await expect(page.locator('.offline-status summary')).toContainText('Offline-ready · saved', { timeout: 60000 });
  await context.route('**/api/chat', route => route.abort('connectionrefused'));
  await page.getByRole('button', { name: /Ask Scout/ }).first().click();
  await expect(page.locator('.scout-conversation [data-weather]')).toHaveAttribute('data-weather', 'plain');
  await page.getByLabel('Ask Scout a question').fill('Will it rain tommorow?');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByRole('log', { name: "Scout's reply" })).toContainText('Saved forecast for Lipa City');
  await expect(page.locator('.scout-conversation [data-weather]')).toHaveAttribute('data-weather', 'thunderstorm');
  await expect(page.locator('.scout-weather-caption')).toHaveCount(0);
});

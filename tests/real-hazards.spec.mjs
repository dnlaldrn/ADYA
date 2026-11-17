import { test, expect } from '@playwright/test';
import { syntheticManifest, syntheticAssessment } from './helpers/hazard-fixtures.mjs';
import { flatScenarios } from '../shared/hazard-contract.mjs';
import { installBasemapFixture, installArchiveFixture } from './helpers/map-fixtures.mjs';
import { mkdir } from 'node:fs/promises';
import { selectHeaderLanguage } from './helpers/header.mjs';
async function enter(page, { absent = false, mapOutage = true, manifest=syntheticManifest(), assessment=syntheticAssessment() } = {}) {
  await page.route('https://nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '0.5', lon: '0.5', display_name: 'Synthetic test point' }] }));
  await page.route('**/api/hazard-releases/current', route => route.fulfill({ status: absent ? 503 : 200, json: absent ? { error: { code: 'release_unavailable', retryable: true } } : manifest }));
  await page.route('**/api/assessments', route => route.fulfill({ json: assessment }));
  if (mapOutage) await page.route('https://tiles.openfreemap.org/**', route => route.abort());
  await page.goto('/'); await page.getByLabel('Your location').fill('Synthetic test point'); await page.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Official warnings', exact: true })).toBeVisible({ timeout: 60000 });
}

test('demo indicators show mapped level, conflicting levels and unknown independently', async ({ page }) => {
  test.setTimeout(90000);
  await page.emulateMedia({reducedMotion:'reduce'});
  const manifest=syntheticManifest(), assessment=syntheticAssessment();
  for (const pkg of flatScenarios(manifest.hazards)) {
    pkg.sourceRecords[0].usage='demo';
    pkg.sourceRecords[0].approval.status='demo-verified';
    pkg.sourceRecords[0].coverage=null;
  }
  flatScenarios(assessment.hazards).forEach((result,index)=>{
    const record=flatScenarios(manifest.hazards)[index].sourceRecords[0];
    Object.assign(result,{state:'unavailable',reason:index===1?'ambiguous_overlap':'coverage_unverified',classification:null,coverageStatus:'unverified_at_point',sourceClassifications:(index===0?['A']:index===1?['A','B']:[]).map((code,i)=>({componentId:record.componentId,datasetId:record.datasetId,datasetVersion:record.datasetVersion,featureId:String(i),subtype:record.subtype,values:{code},source:record.source}))});
  });
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(success){success({coords:{latitude:0.5,longitude:0.5}});}}}));
  await page.route('**/api/hazard-releases/current',route=>route.fulfill({json:manifest}));
  await page.route('**/api/assessments',route=>route.fulfill({json:assessment}));
  await page.route('https://tiles.openfreemap.org/**',route=>route.abort());
  await page.goto('/');await page.getByRole('button',{name:'Use my location',exact:true}).click();
  await expect(page.locator('[data-hazard-id="flood"] .hazard-level-value')).toHaveText('Synthetic A hazard level',{timeout:60000});
  await expect(page.locator('[data-hazard-id="landslide"] .hazard-level-value')).toHaveText('Ambiguous');
  await expect(page.locator('[data-hazard-id="surge"] .hazard-level-value')).toHaveText('Unknown');
  await expect(page.locator('[data-hazard-id="flood"] .hazard-level-note')).toContainText('Coverage at this point has not been verified');
  await expect(page.locator('[data-hazard-id="landslide"] .hazard-level-note')).toContainText('Synthetic A, Synthetic B');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Details: Flood',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Hotlines',exact:true})).toBeVisible();await expect(page.locator('.detail-view .source-metadata')).toHaveCount(0);
  await page.getByRole('button',{name:'Back to assessment',exact:true}).click();
  await page.getByRole('button',{name:/Ask Scout/}).click();
  await page.getByRole('button',{name:'Explain my flood result',exact:true}).click();
  await expect(page.getByRole('log')).toContainText('Synthetic A hazard level');
});
test('range-backed synthetic archives render and ordinary map clicks preserve the assessed point without inspection',async({page})=>{
  test.setTimeout(90000);await page.emulateMedia({reducedMotion:'reduce'});
  const manifest=syntheticManifest();await installBasemapFixture(page);await installArchiveFixture(page,manifest);
  await enter(page,{mapOutage:false,manifest});
  await expect(page.locator('.resident-map')).toHaveAttribute('data-layer-state','available');
  await expect(page.locator('.resident-pin')).toBeVisible();
  const calls=[];page.on('request',request=>{if(request.url().endsWith('/api/assessments'))calls.push(request);});
  await page.locator('.map-canvas canvas').click({position:{x:430,y:300}});
  await expect(page.locator('.map-inspection')).toHaveCount(0);
  expect(calls.length).toBe(0);await expect(page.locator('.hazard-row .classification-tag').filter({hasText:'Synthetic A'})).toHaveCount(3);
  await page.getByLabel('Landslide susceptibility',{exact:true}).check();
  await expect(page.getByLabel('Flood susceptibility',{exact:true})).not.toBeChecked();
});

test('header About and Contact dialogs support keyboard access and narrow screens',async({page})=>{
  await enter(page);
  for (const width of [1440,320]) {
    await page.setViewportSize({width,height:844});
    for (const label of ['About','Contact']) {
      const menu = page.getByRole('button', {name:'Menu',exact:true});
      const compact = await menu.isVisible();
      if (compact) await menu.click();
      const trigger=page.getByRole('button',{name:label,exact:true});
      const returnFocus = compact ? menu : trigger;
      await trigger.focus();await page.keyboard.press('Enter');
      const dialog=page.getByRole('dialog',{name:label,exact:true});
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button',{name:'Close',exact:true})).toBeFocused();
      await page.keyboard.press('Tab');await expect(returnFocus).not.toBeFocused();
      await page.keyboard.press('Shift+Tab');await expect(dialog.getByRole('button',{name:'Close',exact:true})).toBeFocused();
      await page.keyboard.press('Escape');await expect(returnFocus).toBeFocused();
      if (compact) await menu.click();
      await trigger.click();await dialog.getByRole('button',{name:'Close',exact:true}).click();
      await expect(dialog).not.toBeVisible();await expect(returnFocus).toBeFocused();
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await mkdir('.impeccable/review',{recursive:true});
    await page.screenshot({path:`.impeccable/review/header-information-${width}.png`,fullPage:true});
  }
});

test('Prepare lists general steps for each phase and About lists the project references', async ({ page }) => {
  await enter(page);
  await page.getByRole('button', { name: /Prepare/ }).click();
  await expect(page.getByRole('heading', { name: 'Prepare', exact: true })).toBeFocused();
  for (const phase of ['Prepare now', 'When conditions worsen', 'During the event', 'After the event'])
    await expect(page.getByRole('heading', { name: phase, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'PAGASA · Floods' })).toHaveAttribute('href', 'https://www.pagasa.dost.gov.ph/learning-tools/floods');
  await page.getByRole('button', { name: 'Back to assessment' }).click();
  await expect(page.getByRole('heading', { name: 'Official warnings', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'About', exact: true }).click();
  const about = page.getByRole('dialog', { name: 'About', exact: true });
  await expect(about).toContainText('not an official warning service');
  await expect(about.getByRole('link', { name: 'UP NOAH' })).toHaveAttribute('href', 'https://noah.up.edu.ph/');
  await page.keyboard.press('Escape');
  await selectHeaderLanguage(page, 'Filipino');
  await page.getByRole('button', { name: /Maghanda/ }).click();
  await expect(page.getByRole('heading', { name: 'Maghanda ngayon', exact: true })).toBeVisible();
});

for (const width of [1440, 320]) {
  test(`header hotline directory filters municipalities after failed lookup at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.route('https://photon.komoot.io/reverse?**', route => route.fulfill({ status: 503, body: '' }));
    // The first assessment can still be in flight when the warnings heading appears; count only later ones.
    const firstAssessment = page.waitForResponse(response => response.url().endsWith('/api/assessments'));
    await enter(page);
    await firstAssessment;
    const location = await page.locator('.header-location-control').innerText();
    const assessments = [];
    page.on('request', request => { if (request.url().endsWith('/api/assessments')) assessments.push(request); });
    const trigger = page.getByRole('navigation', { name: 'Information' }).getByRole('button', { name: 'Hotlines', exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Hotlines', exact: true });
    await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Retry location lookup' })).toBeVisible();
    await page.keyboard.press('Tab');
    const municipality = dialog.getByRole('combobox', { name: 'Municipality', exact: true });
    await expect(municipality).toBeFocused();
    await expect(municipality.locator('option')).toHaveCount(35);
    await municipality.selectOption('lian');
    await expect(dialog.getByRole('status')).toHaveText('Lian, Batangas');
    await expect(dialog.getByRole('button', { name: 'Retry location lookup' })).toHaveCount(0);
    for (const summary of await dialog.locator('.hotline-category > summary').all()) await summary.click();
    await expect(dialog.getByText('Lian MDRRMO', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Batangas PDRRMO', { exact: true })).toBeVisible();
    await expect(dialog.getByText('National Emergency Hotline', { exact: true }).first()).toBeVisible();
    await expect(dialog.getByText('Poster-listed referral · Nasugbu', { exact: false }).first()).toBeVisible();
    await expect(dialog.locator('a[href="tel:+639652105769"]').first()).toBeVisible();
    await mkdir('.impeccable/review', { recursive: true });
    await dialog.evaluate(element => { element.scrollTop = 0; });
    await page.screenshot({ path: `.impeccable/review/header-hotlines-${width}.png`, fullPage: true });
    await municipality.selectOption('san-jose');
    await expect(dialog.getByRole('status')).toHaveText('San Jose, Batangas');
    await expect(dialog.getByText('San Jose MDRRMO', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Lian MDRRMO', { exact: true })).toHaveCount(0);
    await dialog.getByText('Contact details & sources', { exact: true }).first().click();
    await expect(dialog.getByText(/Numbers have not been call-tested/).first()).toBeVisible();
    await municipality.selectOption('');
    await expect(dialog.getByRole('button', { name: 'Retry location lookup' })).toBeVisible();
    await expect(dialog.getByText('San Jose MDRRMO', { exact: true })).toHaveCount(0);
    await expect(page.locator('.header-location-control')).toHaveText(location);
    expect(assessments).toHaveLength(0);
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });
}

test('header hotline directory works without a map location and translates its municipality selector', async ({ page }) => {
  await installBasemapFixture(page);
  await page.goto('/?live');
  await selectHeaderLanguage(page, 'Filipino');
  await page.getByRole('navigation', { name: 'Impormasyon' }).getByRole('button', { name: 'Mga hotline', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Mga hotline', exact: true });
  const municipality = dialog.getByRole('combobox', { name: 'Lungsod / bayan', exact: true });
  await expect(dialog.getByRole('status')).toContainText('Mga pambansang hotline.');
  await municipality.selectOption('san-pascual');
  await expect(dialog.getByRole('status')).toHaveText('San Pascual, Batangas');
  await expect(dialog.getByText('Tulong sa paglikas', { exact: true })).toBeVisible();
  await dialog.locator('.hotline-category > summary').first().click();
  await expect(dialog.locator('a[href="tel:+639285215113"]').first()).toBeVisible();
  await municipality.selectOption('');
  await expect(dialog.getByRole('status')).toContainText('Mga pambansang hotline.');
  await dialog.getByRole('button', { name: 'Isara', exact: true }).click();
  await expect(dialog).not.toBeVisible();
});

test('assessment omits credits and compact map attribution works with the panel hidden',async({page})=>{
  const manifest=syntheticManifest();
  flatScenarios(manifest.hazards).forEach(hazard=>{
    hazard.products.forEach(product=>{product.attribution='Synthetic tests only. '.repeat(30);});
    hazard.sourceRecords.forEach(record=>{record.source.attribution='Synthetic tests only. '.repeat(30);});
  });
  await installBasemapFixture(page);await installArchiveFixture(page,manifest);
  await enter(page,{mapOutage:false,manifest});
  await expect(page.locator('.resident-pin')).toBeVisible({timeout:30000});
  const footer=page.locator('.map-credits'),attribution=page.locator('.maplibregl-ctrl-attrib');
  await expect(footer).toHaveCount(0);
  await expect(attribution).not.toHaveAttribute('open');
  for(const width of [1440,320]) {
    await page.setViewportSize({width,height:844});
    await attribution.locator('summary').click();
    const inner=attribution.locator('.maplibregl-ctrl-attrib-inner');
    await expect(inner).toBeVisible();
    await expect(inner).toContainText('Synthetic tests only');
    const credits=await inner.boundingBox(),map=await page.locator('.resident-map').boundingBox(),toolbar=await page.locator('.map-toolbar').boundingBox();
    expect(credits.x).toBeGreaterThanOrEqual(map.x);
    expect(credits.x+credits.width).toBeLessThanOrEqual(map.x+map.width);
    expect(credits.y).toBeGreaterThanOrEqual(map.y);
    expect(credits.y+credits.height).toBeLessThanOrEqual(toolbar.y);
    expect(await inner.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true);
    await mkdir('.impeccable/review',{recursive:true});
    await page.screenshot({path:`.impeccable/review/attribution-long-${width}.png`});
    await attribution.locator('summary').click();
  }
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole('button',{name:'Details: Flood',exact:true}).click();
  await expect(footer).toHaveCount(0);
  await page.locator('.hazard-support-scout').click();
  await expect(footer).toHaveCount(0);
  await page.setViewportSize({width:320,height:844});
  await expect(footer).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Hide assessment',exact:true}).click();
  const toggle=page.locator('.maplibregl-ctrl-attrib-button');
  await toggle.focus();await page.keyboard.press('Enter');
  await expect(attribution).toHaveAttribute('open','');
  await expect(attribution.locator('.maplibregl-ctrl-attrib-inner')).toBeVisible();
  await toggle.click();await expect(attribution).not.toHaveAttribute('open');
});

test.describe('map pin placement',()=>{
test.use({hasTouch:true});
test('drop pin selects a map point, cancels with Escape and supports keyboard placement',async({page})=>{
  test.setTimeout(90000);await page.emulateMedia({reducedMotion:'reduce'});
  const manifest=syntheticManifest();await installBasemapFixture(page);await installArchiveFixture(page,manifest);
  await enter(page,{mapOutage:false,manifest});
  await expect(page.locator('.resident-pin')).toBeVisible({timeout:30000});
  const points=[];
  const desktopToolbar=await page.locator('.map-toolbar').boundingBox(),caption=await page.locator('.map-detail-caption').boundingBox();
  expect(caption.y-desktopToolbar.y-desktopToolbar.height).toBeGreaterThanOrEqual(7);
  await page.route('**/api/assessments',route=>{
    const {latitude,longitude}=route.request().postDataJSON();points.push({latitude,longitude});
    return route.fulfill({json:syntheticAssessment({point:{latitude,longitude}})});
  });
  const drop=page.getByRole('button',{name:'Drop pin',exact:true});
  await expect(drop).toBeVisible();
  await expect(page.locator('.map-toolbar .map-pin-button')).toHaveCount(1);
  await drop.click();await expect(drop).toHaveAttribute('aria-pressed','true');
  await mkdir('.impeccable/review',{recursive:true});await page.screenshot({path:'.impeccable/review/drop-pin-desktop.png',fullPage:true});
  await page.keyboard.press('Escape');await expect(drop).toBeFocused();await expect(drop).toHaveAttribute('aria-pressed','false');expect(points).toHaveLength(0);
  await drop.click();await page.locator('.map-canvas canvas').click({position:{x:430,y:300}});
  await expect(page.locator('.resident-pin')).toContainText('Pinned location');
  await expect.poll(()=>points.length).toBe(1);
  expect(points[0]).not.toEqual({latitude:0.5,longitude:0.5});
  await expect(page.getByRole('button',{name:'Check another location',exact:true})).toContainText('Pinned location');
  await expect(page.locator('.map-inspection')).toHaveCount(0);
  await expect(drop).toHaveAttribute('aria-pressed','false');
  await drop.click();await expect(page.locator('.map-canvas canvas')).toBeFocused();
  await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');
  await expect.poll(()=>points.length).toBe(2);
  expect(points[1]).not.toEqual(points[0]);
  await expect(page.locator('.resident-pin')).toBeVisible();
  await page.setViewportSize({width:390,height:844});await expect(drop).toBeVisible();
  await drop.click();await expect(page.getByRole('status').filter({hasText:'Tap or click the map'})).toBeVisible();
  await page.screenshot({path:'.impeccable/review/drop-pin-mobile.png',fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('.map-canvas canvas').tap({position:{x:70,y:70}});
  await expect.poll(()=>points.length).toBe(3);await expect(page.locator('.resident-pin')).toBeVisible();
  await page.setViewportSize({width:320,height:844});
  const toolbarBounds=await page.locator('.map-toolbar').boundingBox(),pinBounds=await drop.boundingBox();
  expect(pinBounds.x+pinBounds.width).toBeLessThanOrEqual(toolbarBounds.x+toolbarBounds.width);
  expect(toolbarBounds.x+toolbarBounds.width).toBeLessThanOrEqual(320);
  const attributionBounds=await page.locator('.maplibregl-ctrl-attrib-button').boundingBox();
  expect(toolbarBounds.x+toolbarBounds.width).toBeLessThanOrEqual(attributionBounds.x);
});
});
test('hazard archive outage reports layer error and preserves validated text',async({page})=>{
  await installBasemapFixture(page);await page.route('**/*.pmtiles',route=>route.abort());
  await enter(page,{mapOutage:false});
  await expect(page.getByText(/Flood layer error/)).toBeVisible();
  await expect(page.locator('.hazard-row .classification-tag').filter({hasText:'Synthetic A'})).toHaveCount(3);
});
test('synthetic interface screenshots disclose provenance and fit enlarged narrow text',async({page})=>{
  await enter(page);await mkdir('.impeccable/review',{recursive:true});
  await page.locator('.hazard-levels').scrollIntoViewIfNeeded();
  await page.screenshot({path:'.impeccable/review/hazard-synthetic-desktop.png',fullPage:true});
  await page.locator('.hazard-levels').screenshot({path:'.impeccable/review/hazard-levels-desktop.png'});
  await page.setViewportSize({width:390,height:844});
  await page.locator('.hazard-levels').screenshot({path:'.impeccable/review/hazard-levels-mobile.png'});
  await page.getByRole('button',{name:'Details: Flood',exact:true}).click();
  await page.screenshot({path:'.impeccable/review/hazard-synthetic-mobile-source.png',fullPage:true});
  await page.setViewportSize({width:320,height:844});await page.addStyleTag({content:'html {font-size:125%}'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('denied optional geolocation keeps location search usable',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(_success,failure){failure({code:1,message:'Synthetic denial'});}}}));
  await page.goto('/');await page.getByRole('button',{name:'Use my location',exact:true}).click();
  await expect(page.getByLabel('Your location')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Official warnings',exact:true})).toHaveCount(0);
});
test('successful optional geolocation enters directly with reduced motion',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(success){success({coords:{latitude:0.5,longitude:0.5}});}}}));
  await page.route('**/api/hazard-releases/current',route=>route.fulfill({json:syntheticManifest()}));
  await page.route('**/api/assessments',route=>route.fulfill({json:syntheticAssessment()}));
  await page.route('https://tiles.openfreemap.org/**',route=>route.abort());
  await page.goto('/');await page.getByRole('button',{name:'Use my location',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(page.locator('.hazard-row .classification-tag').filter({hasText:'Synthetic A'})).toHaveCount(3);
  await expect(page.getByRole('button',{name:'Check this location'})).toHaveCount(0);
});
test('real route displays three independent source-backed rows and disconnected providers', async ({ page }) => {
  await enter(page);
  await expect(page.locator('.assessment-panel .map-credits')).toHaveCount(0);
  await expect(page.locator('.hazard-row .classification-tag').filter({ hasText: 'Synthetic A' })).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Hazard levels in your area', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Landslide', exact: true })).toBeVisible();
  await expect(page.getByText('DEMONSTRATION DATA · UI MOCKUP')).toHaveCount(0);
  await expect(page.locator('.assessment-section.warnings .live-warnings')).toBeVisible();
  await expect(page.getByText('Map unavailable', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Details: Flood', exact: true }).click();
  await expect(page.getByRole('heading',{name:'Hotlines',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Critical facilities',exact:true})).toBeVisible();
});
test('no published release preserves point and offers retry without a fixture result', async ({ page }) => {
  await enter(page, { absent: true });
  await expect(page.getByText('Unavailable', { exact: true })).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Retry assessment', exact: true })).toBeVisible();
  await expect(page.getByText('Synthetic A')).toHaveCount(0);
});
test('Scout reads validated context and collapse keeps its conversation', async ({ page }) => {
  await enter(page); await page.getByRole('button', { name: /Ask Scout/ }).click();
  await page.getByRole('button', { name: 'Explain my flood result', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('Synthetic A');
  await page.getByRole('button', { name: 'Hide assessment', exact: true }).click();
  await page.getByRole('button', { name: 'Show assessment', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('Synthetic A');
  await page.getByRole('button', { name: 'Check another location', exact: true }).click();
  await expect(page.getByLabel('Search for a location')).toHaveValue('Synthetic test point');
  await expect(page.locator('.earth-hero')).toHaveCount(0);
});
test('narrow source view fits without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 }); await enter(page);
  await page.getByRole('button', { name: 'Details: Storm surge', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a blank area inside verified coverage reads Very low with its caveat and no scenario picker',async({page})=>{
  test.setTimeout(90000);
  const manifest=syntheticManifest(),assessment=syntheticAssessment();
  for(const pkg of flatScenarios(manifest.hazards))pkg.sourceRecords[0].rules.noIntersectionClass={classification:'Very low',evidenceRefs:['synthetic-document']};
  Object.assign(assessment.hazards[0].results[0],{classification:'Very low'});
  await enter(page,{manifest,assessment});
  const flood=page.locator('[data-hazard-id="flood"]');
  await expect(flood.locator('.hazard-level-value')).toHaveText('Very low hazard level');
  await expect(flood.locator('.hazard-level-note')).toContainText('not a guarantee of safety');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.locator('.scenario-summary')).toHaveCount(0);
  await page.getByLabel('Flood susceptibility',{exact:true}).check();
  await page.getByRole('button',{name:'Details: Flood',exact:true}).click();
  const legend=page.locator('.hazard-legend-details');
  await expect(legend.locator('.hazard-legend p').first()).toHaveText('Very low');
  await expect(legend).toContainText('Where levels overlap, the higher level is shown');
  await expect(legend).not.toContainText('do not establish a classification');
});

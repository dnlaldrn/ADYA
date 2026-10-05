import { test,expect } from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const validation=JSON.parse(await readFile(process.env.BATANGAS_ACCEPTANCE_PATH,'utf8'));
if(!validation.passed || !validation.actualBatangas || validation.synthetic || validation.usage!=='demo' || validation.releaseEligible!==false)throw Error('Actual source-backed private demo validation required');
test('actual private demo uses real API and range archives and preserves uncertainty',async({page,request},info)=>{
 const manifestResponse=await request.get('/api/hazard-releases/current');expect(manifestResponse.ok()).toBe(true);
 const manifest=await manifestResponse.json();expect(manifest).toEqual(validation.manifest);
 for(const r of manifest.hazards.flatMap(h=>h.sourceRecords)){expect(r.synthetic).toBe(false);expect(r.usage).toBe('demo');expect(r.approval.status).toBe('demo-verified');expect(r.source.attribution).toBeTruthy();}
 expect(validation.cases.length).toBeGreaterThan(0);
 for(const item of validation.cases){const response=await request.post('/api/assessments',{data:{...item.point,releaseId:manifest.releaseId}});expect(response.ok()).toBe(true);const actual=await response.json();expect(actual.releaseId).toBe(manifest.releaseId);for(const expected of item.expected){const result=actual.hazards.find(h=>h.hazardId===expected.hazardId);for(const field of ['state','reason','classification','coverageStatus'])expect(result[field]).toEqual(expected[field]);expect(result.sourceClassifications.map(s=>s.featureId).sort()).toEqual([...expected.featureIds].sort());}}
 const errors=[],ranges=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('.pmtiles')&&r.status()===206)ranges.push(r.url());});
 await page.goto('/');await page.getByRole('button',{name:'Use my location',exact:true}).focus();await page.keyboard.press('Enter');
 await expect(page.locator('.assessment-panel')).toHaveAttribute('data-release-id',manifest.releaseId);
 await expect(page.locator('.pilot-notice')).toContainText('coverage is unverified');
 await expect(page.locator('.hazard-row')).toHaveCount(3);await expect(page.locator('.hazard-row[data-state="unavailable"]')).toHaveCount(3);
 await expect(page.locator('.resident-map')).toHaveAttribute('data-layer-state','available',{timeout:90000});
 await expect(page.locator('.resident-pin')).toBeVisible();
 const layers=page.getByRole('button',{name:'Layers',exact:true});if(!await page.getByLabel('Flood susceptibility',{exact:true}).isVisible())await layers.click();
 for(const label of ['Flood susceptibility','Landslide susceptibility','Storm surge']){await page.getByLabel(label,{exact:true}).check();await expect(page.locator('.resident-map')).toHaveAttribute('data-layer-state','available');}
 const legend=page.getByRole('button',{name:'Legend',exact:true});if(!await page.locator('.map-legend').isVisible())await legend.click();
 await expect(page.locator('.map-legend')).toContainText('Crosshatch');
 expect(ranges.length).toBeGreaterThanOrEqual(3);
 await mkdir('var/hazards/phase2/demo-browser',{recursive:true});await page.screenshot({path:`var/hazards/phase2/demo-browser/${info.project.name}.png`,fullPage:true});
 await page.getByRole('button',{name:'Details: Flood',exact:true}).click();await expect(page.getByRole('heading',{name:'Hotlines',exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Critical facilities',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`var/hazards/phase2/demo-browser/${info.project.name}-source.png`,fullPage:true});
 await page.getByRole('button',{name:'Back to assessment',exact:true}).click();await page.getByRole('button',{name:/Ask Scout/}).click();await page.getByRole('button',{name:'Explain my flood result',exact:true}).click();await expect(page.getByRole('log')).toContainText('Coverage at this point has not been verified.');
 expect(errors).toEqual([]);await writeFile(`var/hazards/phase2/demo-browser/${info.project.name}.json`,JSON.stringify({purpose:'automated-demo-browser-observation',releaseId:manifest.releaseId,realApi:true,archiveRangeResponses:ranges.length,pageErrors:errors,noHorizontalOverflow:true},null,2));
 await page.getByRole('button',{name:'Check another location',exact:true}).click();await expect(page.getByRole('combobox',{name:'Search for a location'})).toHaveValue('Your current location');
});

test('actual source interior points expose mapped levels with coverage caveats',async({page,context},info)=>{
 for(const hazardId of ['flood','landslide','surge']) {
  const item=validation.cases.find(item=>item.kind==='source_interior' && item.id.includes(`-${hazardId}-`) && item.expected.find(result=>result.hazardId===hazardId)?.featureIds.length===1);
  expect(item).toBeTruthy();
  await context.setGeolocation(item.point);
  await page.goto('/');await page.getByRole('button',{name:'Use my location',exact:true}).click();
  const row=page.locator(`.hazard-row[data-hazard-id="${hazardId}"]`);
  await expect(row.locator('.hazard-level-value')).toContainText('hazard level',{timeout:30000});
  await expect(row.locator('.hazard-level-value')).toHaveAttribute('data-indicator','source');
  await expect(row.locator('.hazard-level-note')).toContainText('Coverage at this point has not been verified');
  await expect(row).toHaveAttribute('data-state','available');
  await row.scrollIntoViewIfNeeded();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:`var/hazards/phase2/demo-browser/${info.project.name}-${hazardId}-indicator.png`,fullPage:true});
 }
});

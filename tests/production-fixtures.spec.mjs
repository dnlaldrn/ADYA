import { test, expect } from '@playwright/test';
import { readdir, readFile } from 'node:fs/promises';
// Builds check the API before showing the globe; the preview server has no API behind it.
test.beforeEach(async ({ context }) => { await context.route('**/api/health', route => route.fulfill({ json: { ok: true } })); });
test('production assets contain no resident demo modules or fixture geometry',async()=>{
 const files=await readdir('dist/assets');
 expect(files.some(file=>/DemoAssessment|fixtures|demoGeometry/.test(file))).toBe(false);
 for(const file of files.filter(file=>file.endsWith('.js'))){
  const content=await readFile(`dist/assets/${file}`,'utf8');
  for(const marker of ['demo-cells','DEMONSTRATION DATA · UI MOCKUP','Synthetic software fixture; not Batangas hazard evidence'])expect(content).not.toContain(marker);
 }
});
test('built production ignores demo query even when built in demo mode', async ({ page }) => {
  await page.goto('/?demo');
  await expect(page.getByLabel('Your location')).toBeVisible();
  await expect(page.getByRole('complementary',{name:'Resident assessment'})).toHaveCount(0);
  await expect(page.getByText('DEMONSTRATION DATA · UI MOCKUP')).toHaveCount(0);
});
test('production selection without a release exposes retry and no sample assessment',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('https://nominatim.openstreetmap.org/search?**',route=>route.fulfill({json:[{lat:'0.5',lon:'0.5',display_name:'Synthetic production-flow point'}]}));
 await page.route('**/api/hazard-releases/current',route=>route.fulfill({status:503,json:{error:{code:'release_unavailable',retryable:true}}}));
 await page.route('https://tiles.openfreemap.org/**',route=>route.abort());
 await page.goto('/?demo');await page.getByLabel('Your location').fill('Synthetic production-flow point');await page.getByRole('button',{name:'Go',exact:true}).click();
 await expect(page.getByRole('button',{name:'Retry assessment',exact:true})).toBeVisible();
 await expect(page.locator('.hazard-row .unavailable-tag')).toHaveCount(3);
 await expect(page.getByText('DEMONSTRATION DATA · UI MOCKUP')).toHaveCount(0);
});

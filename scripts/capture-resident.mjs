import { chromium, expect } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { argumentsFrom } from '../tools/hazards/files.mjs';
const args=argumentsFrom(process.argv.slice(2));
if(!args['base-url']||!args.cases||!args.case||!args['output-root'])throw new Error('Required: --base-url --cases --case --output-root');
const cases=JSON.parse(await readFile(args.cases,'utf8'));
if(cases.synthetic)throw new Error('Real-release capture cannot use synthetic acceptance cases');
const item=cases.cases.find(value=>value.id===args.case);
if(!item?.searchQuery||!item.point||!cases.releaseId)throw new Error('A reviewed case requires searchQuery, point and releaseId');
await mkdir(args['output-root'],{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1672,height:941}});
 await page.goto(args['base-url']);
 await page.getByLabel('Your location').fill(item.searchQuery);
 const assessmentPromise=page.waitForResponse(response=>response.url().endsWith('/api/assessments')&&response.request().method()==='POST');
 await page.getByRole('button',{name:'Go',exact:true}).click();
 const response=await assessmentPromise;if(!response.ok())throw new Error('Reviewed release unavailable');
 const assessment=await response.json();
 expect(assessment.releaseId).toBe(cases.releaseId);expect(assessment.point).toEqual(item.point);
 await page.locator('.assessment-panel').waitFor();
 for(const [width,height] of [[1672,941],[1440,900],[390,844],[320,844]]){
  await page.setViewportSize({width,height});
  await page.screenshot({path:path.join(args['output-root'],`${item.id}-${width}.png`),fullPage:true});
 }
 await page.getByRole('button',{name:'Source & details: Flood',exact:true}).click();
 await page.screenshot({path:path.join(args['output-root'],`${item.id}-source.png`),fullPage:true});
 console.log('Reviewed case screenshots captured; visual/GIS sign-off remains separate.');
}finally{await browser.close();}

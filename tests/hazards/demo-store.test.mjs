import test from 'node:test';
import assert from 'node:assert/strict';
import { syntheticValidation } from '../helpers/validation-fixtures.mjs';

test('explicit demo store serves one accepted demo with no database publication or pointer writes',async()=>{
  const {createDemoStore}=await import('../../server/hazards/demo-store.mjs');const f=syntheticValidation();f.context.demo=true;for(const p of f.context.hazardPackages)for(const record of p.sourceRecords){record.usage='demo';record.approval.status='demo-verified';}
  f.manifest.hazards=f.manifest.hazards.map((h,i)=>({...h,scenarios:[{...f.context.hazardPackages[i],products:h.scenarios[0].products,legend:h.scenarios[0].legend}]}));
  const store=await createDemoStore(f.deps.store,{releaseId:f.context.releaseId,manifest:f.manifest});assert.equal((await store.getCurrentRelease()).releaseId,f.context.releaseId);assert.equal(await store.getPublishedRelease('wrong'),null);assert.equal((await store.getReleaseContext(f.context.releaseId,['published'])).demo,true);
  f.context.demo=false;await assert.rejects(createDemoStore(f.deps.store,{releaseId:f.context.releaseId,manifest:f.manifest}),/demo/i);
});

test('buildDemoManifest nests the product report into a valid manifest with the import defaults',async()=>{
  const {buildDemoManifest}=await import('../../server/hazards/demo-store.mjs');
  const {validateManifest,flatScenarios}=await import('../../shared/hazard-contract.mjs');
  const f=syntheticValidation();
  const manifest=buildDemoManifest(f.context,{...f.deps.productReport,generatedAt:'2026-10-28T00:00:00.000Z'});
  assert.equal(validateManifest(manifest).schemaVersion,2);
  assert.deepEqual(manifest.hazards.map(h=>h.hazardId),['flood','landslide','surge']);
  assert.equal(flatScenarios(manifest.hazards).length,f.context.hazardPackages.length);
});

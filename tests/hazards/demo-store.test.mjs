import test from 'node:test';
import assert from 'node:assert/strict';
import { syntheticValidation } from '../helpers/validation-fixtures.mjs';

test('explicit demo store serves one accepted demo with no database publication or pointer writes',async()=>{
  const {createDemoStore}=await import('../../server/hazards/demo-store.mjs');const f=syntheticValidation();f.context.demo=true;for(const p of f.context.hazardPackages)for(const record of p.sourceRecords){record.usage='demo';record.approval.status='demo-verified';}
  f.manifest.hazards=f.context.hazardPackages.map((h,i)=>({...h,products:f.manifest.hazards[i].products,legend:f.manifest.hazards[i].legend}));
  const store=await createDemoStore(f.deps.store,{releaseId:f.context.releaseId,manifest:f.manifest});assert.equal((await store.getCurrentRelease()).releaseId,f.context.releaseId);assert.equal(await store.getPublishedRelease('wrong'),null);assert.equal((await store.getReleaseContext(f.context.releaseId,['published'])).demo,true);
  f.context.demo=false;await assert.rejects(createDemoStore(f.deps.store,{releaseId:f.context.releaseId,manifest:f.manifest}),/demo/i);
});

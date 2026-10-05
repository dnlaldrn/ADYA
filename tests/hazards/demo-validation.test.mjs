import test from 'node:test';
import assert from 'node:assert/strict';
import { syntheticValidation } from '../helpers/validation-fixtures.mjs';
import { sha256 } from '../../tools/hazards/files.mjs';
import { mapPolicyIdentity } from '../../tools/hazards/map-policy.mjs';

test('automated demo validation binds sources, map policy and products without GIS sign-off',async()=>{
  const {validateDemo}=await import('../../tools/hazards/validate-demo.mjs');const f=syntheticValidation();f.context.demo=true;for(const h of f.context.hazardPackages)for(const r of h.sourceRecords){r.usage='demo';r.approval.status='demo-verified';}
  f.context.boundaryRecord.usage='demo';f.context.boundaryRecord.approval.status='demo-verified';
  f.deps.productReport.mapPolicy={inventory:[],inventorySha256:sha256('[]'),policySha256:mapPolicyIdentity(f.context,undefined),blockers:[]};f.deps.productReport.usage='demo';
  const result=await validateDemo(f.context.releaseId,{...f.deps,cases:f.validationSet.cases,tileSamples:f.validationSet.tileSamples});assert.equal(result.passed,true,JSON.stringify(result.blockers));assert.equal(result.independentGisSignoff,false);assert.equal(result.releaseEligible,false);
  f.deps.productReport.mapPolicy.blockers=['unexplained'];assert.equal((await validateDemo(f.context.releaseId,{...f.deps,cases:f.validationSet.cases})).passed,false);
});

test('demo validation rejects repeated hazard expectations and mismatched boundary identity',async()=>{
  const {validateDemo}=await import('../../tools/hazards/validate-demo.mjs');const f=syntheticValidation();f.context.demo=true;
  for(const r of [...f.context.hazardPackages.flatMap(h=>h.sourceRecords),f.context.boundaryRecord]){r.usage='demo';r.approval.status='demo-verified';}
  f.deps.productReport.mapPolicy={inventory:[],inventorySha256:sha256('[]'),policySha256:mapPolicyIdentity(f.context,undefined),blockers:[]};f.deps.productReport.usage='demo';
  assert.equal((await validateDemo(f.context.releaseId,{...f.deps,cases:f.validationSet.cases,tileSamples:f.validationSet.tileSamples})).passed,true);
  const cases=structuredClone(f.validationSet.cases);cases[0].expected=Array(3).fill(cases[0].expected[0]);
  assert.equal((await validateDemo(f.context.releaseId,{...f.deps,cases,tileSamples:f.validationSet.tileSamples})).passed,false);
  f.deps.productReport.boundaryProduct.datasetId='changed-boundary';
  assert.equal((await validateDemo(f.context.releaseId,{...f.deps,cases:f.validationSet.cases})).passed,false);
});
test('demo validation requires an archive for every contributing component',async()=>{
  const {validateDemo}=await import('../../tools/hazards/validate-demo.mjs');const f=syntheticValidation();f.context.demo=true;
  for(const r of [...f.context.hazardPackages.flatMap(h=>h.sourceRecords),f.context.boundaryRecord]){r.usage='demo';r.approval.status='demo-verified';}
  const h=f.context.hazardPackages[0],peer={...h.sourceRecords[0],componentId:'peer',datasetId:'peer'};h.sourceRecords.push(peer);
  f.deps.productReport.mapPolicy={inventory:[],inventorySha256:sha256('[]'),policySha256:mapPolicyIdentity(f.context,undefined),blockers:[]};f.deps.productReport.usage='demo';
  const result=await validateDemo(f.context.releaseId,{...f.deps,cases:f.validationSet.cases,tileSamples:f.validationSet.tileSamples});assert.ok(result.blockers.some(b=>/component.*product/i.test(b)));
});

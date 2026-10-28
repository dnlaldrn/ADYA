import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCandidate, publishCandidate } from '../../server/hazards/releases.mjs';
import { syntheticManifest } from '../helpers/hazard-fixtures.mjs';
import { flatScenarios } from '../../shared/hazard-contract.mjs';
import { syntheticValidation } from '../helpers/validation-fixtures.mjs';
import { validateReleaseAgainstCases } from '../../tools/hazards/validate-release.mjs';
async function mockGate() {
 const {manifest,context,validationSet,deps}=syntheticValidation();
 // This models the approval branch solely in memory; no source/runtime publication occurs.
 context.synthetic=false;context.boundaryRecord.synthetic=false;for(const record of context.hazardPackages.flatMap(h=>h.sourceRecords))record.synthetic=false;
 const validationReport=await validateReleaseAgainstCases(manifest.releaseId,validationSet,deps);
 return {manifest,context,deps:{...deps,validationReport}};
}
test('publication reconciles accepted boundary and same-release identity before any writes',async()=>{
 const {manifest,context,deps}=await mockGate();
 assert.equal((await validateCandidate(manifest.releaseId,deps)).publishable,true);
 context.boundaryRecord={...context.boundaryRecord,datasetId:'another-boundary'};
 const mismatch=await validateCandidate(manifest.releaseId,deps);assert.ok(mismatch.blockers.some(reason=>/boundary/i.test(reason)));
 const good=await mockGate();delete good.deps.validationReport.inputHashes.boundary;
 assert.ok((await validateCandidate(good.manifest.releaseId,good.deps)).blockers.some(reason=>/hash/i.test(reason)));
 const release=await mockGate();release.deps.validationReport.manifest.releaseId='another-release';
 for(const product of [...flatScenarios(release.deps.validationReport.manifest.hazards).flatMap(h=>h.products),release.deps.validationReport.manifest.pilotBoundary.product])product.url=product.url.replace('synthetic-release','another-release');
 assert.ok((await validateCandidate(release.manifest.releaseId,release.deps)).blockers.some(reason=>/release/i.test(reason)));
});
test('artifact failure rolls database publication back before current pointer mutation',async()=>{
 const {manifest,deps}=await mockGate(),queries=[];
 deps.store.pool={connect:async()=>({query:async sql=>{queries.push(sql);return {rows:sql.includes('FOR UPDATE')?[{created_at:new Date()}]:[]};},release(){}})};
 deps.finalizeArtifacts=async()=>{throw new Error('Synthetic copy failure');};
 await assert.rejects(publishCandidate(manifest.releaseId,deps),/copy failure/);
 assert.ok(queries.includes('ROLLBACK'));assert.ok(!queries.some(sql=>sql.includes('UPDATE hazard_releases')||sql.startsWith('INSERT INTO current_release')));
});
test('publication blocks synthetic data and missing independent evidence', async () => {
  const manifest = syntheticManifest();
  const store = { getReleaseContext: async () => ({ releaseId: manifest.releaseId, synthetic: true, hazardPackages: flatScenarios(manifest.hazards) }) };
  const result = await validateCandidate(manifest.releaseId, { store, validationReport: null });
  assert.equal(result.publishable, false);
  assert.ok(result.blockers.some(reason => /synthetic/i.test(reason)));
});
test('unknown candidate never changes current release', async () => {
  let writes = 0;
  const result = await validateCandidate('missing', { store: { getReleaseContext: async () => null, publish: () => { writes++; } } });
  assert.equal(result.publishable, false); assert.equal(writes, 0);
});
test('publication blocks a manifest that drops an accepted scenario package',async()=>{
 const {manifest,context,deps}=await mockGate();
 context.hazardPackages.push({...structuredClone(context.hazardPackages[0]),scenario:{...context.hazardPackages[0].scenario,id:'extra-scenario'}});
 const result=await validateCandidate(manifest.releaseId,deps);
 assert.ok(result.blockers.includes('Manifest does not match accepted import'));
});

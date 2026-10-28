import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAssessmentSession } from '../../src/resident/assessmentSession.js';
import { syntheticManifest, syntheticAssessment } from '../helpers/hazard-fixtures.mjs';
function deferred() { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; }
test('late responses after reset cannot repopulate session even when abort is ignored', async () => {
  const pending = deferred(); const changes = [];
  const session = createAssessmentSession({ api: { fetchCurrentRelease: async () => syntheticManifest(), fetchAssessment: () => pending.promise }, onChange: state => changes.push(state) });
  const request = session.select({ latitude: 0.5, longitude: 0.5 });
  await new Promise(resolve => setImmediate(resolve)); session.reset();
  pending.resolve(syntheticAssessment()); await request;
  assert.equal(changes.at(-1).phase, 'idle'); assert.equal(changes.at(-1).assessment, null);
});
test('retry retains release and failed refresh retains coherent prior pair', async () => {
  let manifestCalls=0, assessmentCalls=0; const changes=[];
  const session=createAssessmentSession({ api:{ fetchCurrentRelease:async()=>{manifestCalls++;return syntheticManifest();}, fetchAssessment:async()=>{assessmentCalls++; if(assessmentCalls===3) throw new Error('outage'); return syntheticAssessment();} }, onChange:s=>changes.push(s) });
  await session.select({latitude:0.5,longitude:0.5}); await session.retry();
  assert.equal(manifestCalls,1); await session.refresh();
  assert.equal(changes.at(-1).release.releaseId,'synthetic-release'); assert.ok(changes.at(-1).assessment); assert.ok(changes.at(-1).error);
});
test('point mismatch rejects otherwise valid response', async () => {
  let state;
  const session=createAssessmentSession({ api:{fetchCurrentRelease:async()=>syntheticManifest(),fetchAssessment:async()=>syntheticAssessment({point:{latitude:1,longitude:1}})},onChange:s=>{state=s;} });
  await session.select({latitude:0.5,longitude:0.5}); assert.equal(state.phase,'error'); assert.equal(state.assessment,null);
});
test('same release ID cannot mix a different hazard dataset version into the session',async()=>{
 let state;const assessment=syntheticAssessment();assessment.hazards[0].results[0].datasetVersion='b'.repeat(64);
 const session=createAssessmentSession({api:{fetchCurrentRelease:async()=>syntheticManifest(),fetchAssessment:async()=>assessment},onChange:next=>{state=next;}});
 await session.select({latitude:0.5,longitude:0.5});assert.equal(state.phase,'error');assert.equal(state.assessment,null);
});
test('an assessment scenario missing from the release is rejected',async()=>{
 let state;const assessment=syntheticAssessment();assessment.hazards[0].results[0].scenario={...assessment.hazards[0].results[0].scenario,id:'not-in-release'};assessment.hazards[0].defaultScenario='not-in-release';
 const session=createAssessmentSession({api:{fetchCurrentRelease:async()=>syntheticManifest(),fetchAssessment:async()=>assessment},onChange:next=>{state=next;}});
 await session.select({latitude:0.5,longitude:0.5});assert.equal(state.phase,'error');
});

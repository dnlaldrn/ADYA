import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateReleaseAgainstCases } from '../../tools/hazards/validate-release.mjs';
import { syntheticManifest } from '../helpers/hazard-fixtures.mjs';
import { syntheticValidation } from '../helpers/validation-fixtures.mjs';
import { flatScenarios } from '../../shared/hazard-contract.mjs';
test('complete synthetic validation compares source attributes but cannot approve real publication',async()=>{
 const {manifest,validationSet,deps}=syntheticValidation();
 const report=await validateReleaseAgainstCases(manifest.releaseId,validationSet,deps);
 assert.equal(report.passed,true,JSON.stringify(report.blockers));assert.equal(report.synthetic,true);
 const wrong=structuredClone(validationSet);wrong.cases[0].expected[0].sourceClassifications[0].values.code='WRONG';
 assert.equal((await validateReleaseAgainstCases(manifest.releaseId,wrong,deps)).passed,false);
});
test('validation rejects empty outcomes, duplicate hazards and omitted archive inventory',async()=>{
 const {manifest,validationSet,deps}=syntheticValidation();
 const empty=structuredClone(validationSet);for(const item of empty.cases)item.expected=item.expected.map(({hazardId})=>({hazardId}));
 assert.equal((await validateReleaseAgainstCases(manifest.releaseId,empty,deps)).passed,false);
 const duplicate=structuredClone(validationSet);duplicate.cases[0].expected[1]=duplicate.cases[0].expected[0];
 assert.equal((await validateReleaseAgainstCases(manifest.releaseId,duplicate,deps)).passed,false);
 assert.equal((await validateReleaseAgainstCases(manifest.releaseId,validationSet,{...deps,productReport:{...deps.productReport,products:[]}})).passed,false);
});
test('validation cannot claim success without independent cases or matching source hashes', async () => {
  const manifest=syntheticManifest();
  const context={releaseId:manifest.releaseId,boundaryId:'b',boundaryRecord:{synthetic:true},synthetic:true,hazardPackages:flatScenarios(manifest.hazards)};
  const store={getReleaseContext:async()=>context};
  const report=await validateReleaseAgainstCases(manifest.releaseId,{cases:[],inputHashes:{},gisReview:null},{store});
  assert.equal(report.passed,false);assert.equal(report.synthetic,true);assert.ok(report.blockers.length);
});
test('validated manifest nests scenario packages under each hazard with defaults',async()=>{
 const {manifest,validationSet,deps}=syntheticValidation();
 const report=await validateReleaseAgainstCases(manifest.releaseId,validationSet,deps);
 assert.ok(report.manifest,'manifest built');
 assert.deepEqual(report.manifest.hazards.map(h=>[h.hazardId,h.defaultScenario,h.scenarios.length]),[['flood','synthetic-scenario',1],['landslide','synthetic-scenario',1],['surge','synthetic-scenario',1]]);
 assert.equal(report.manifest.schemaVersion,2);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest, validateAssessment, validateSourceRecord, validateRequest } from '../../shared/hazard-contract.mjs';
import { syntheticManifest, syntheticAssessment, syntheticSource, syntheticResult, withExtraScenario } from '../helpers/hazard-fixtures.mjs';
import { packageKey, nestByHazard, flatScenarios } from '../../shared/hazard-contract.mjs';
test('manifest rejects unrelated product and unreviewed legend identities',()=>{
  const manifest=syntheticManifest();
  manifest.hazards[0].scenarios[0].products[0]={...manifest.hazards[0].scenarios[0].products[0],datasetId:'unrelated',url:'/hazard-products/synthetic-release/unrelated/product.pmtiles'};
  assert.throws(()=>validateManifest(manifest));
  const legend=syntheticManifest();legend.hazards[0].scenarios[0].legend[0].displayClass='Unreviewed';
  assert.throws(()=>validateManifest(legend));
});
test('manifest rejects conflicting class ordering across reviewed component mappings',()=>{
 const manifest=syntheticManifest(),record=structuredClone(manifest.hazards[0].scenarios[0].sourceRecords[0]);
 record.componentId='other-component';record.classMapping[0].paletteKey='4';
 manifest.hazards[0].scenarios[0].sourceRecords.push(record);manifest.hazards[0].scenarios[0].legend.push(...record.classMapping);
 assert.throws(()=>validateManifest(manifest),/class|palette|order/i);
});

test('manifest requires all three independent hazards and immutable products', () => {
  assert.equal(validateManifest(syntheticManifest()).hazards.length, 3);
  assert.throws(() => validateManifest(syntheticManifest({ hazards: [] })));
  const manifest = syntheticManifest(); manifest.hazards[2].hazardId = 'flood';
  assert.throws(() => validateManifest(manifest));
  const invalid = syntheticManifest(); invalid.hazards[0].scenarios[0].products[0].url = '/current.pmtiles';
  assert.throws(() => validateManifest(invalid));
});
test('results require provenance, actual query time and explicit unknown source dates', () => {
  const response = syntheticAssessment(); assert.equal(validateAssessment(response).hazards[0].results[0].datasetDate, null);
  for (const key of Object.keys(response.hazards[0].results[0])) {
    const invalid = structuredClone(response); delete invalid.hazards[0].results[0][key];
    assert.throws(() => validateAssessment(invalid), key);
  }
  const wrong = syntheticAssessment(); wrong.hazards[0].results[0].state = 'loading'; assert.throws(() => validateAssessment(wrong));
  wrong.hazards[0].results[0].state = 'unavailable'; assert.throws(() => validateAssessment(wrong));
});
test('source contracts preserve publisher version unknown separately from immutable identity', () => {
  const source = validateSourceRecord(syntheticSource());
  assert.equal(source.publisherVersion, null); assert.notEqual(source.datasetVersion, null);
  assert.notEqual(source.source.publisher, source.source.distributor);
});
test('request rejects invalid numeric and range inputs without coercion', () => {
  assert.equal(validateRequest({ latitude: 0, longitude: 0, releaseId: 'r' }).latitude, 0);
  for (const latitude of [NaN, Infinity, null, '14', 91, -91]) assert.throws(() => validateRequest({ latitude, longitude: 1, releaseId: 'r' }));
  assert.throws(() => validateRequest({ latitude: 1, longitude: 181, releaseId: 'r' }));
  assert.throws(() => validateRequest({ latitude: 1, longitude: 1 }));
});
const automatedProvenance=()=>({schemaVersion:2,automated:true,method:'structure',sourceId:'flood-25yr-batangas',layerMember:'flood/flood-25yr/Batangas/B.shp',inventory:{file:'extracted/inventory.json',sha256:'b'.repeat(64)},prepareReport:{file:'prepared/flood/flood-25yr/Batangas/prepare-report.json',sha256:'c'.repeat(64)},archiveSha256:'d'.repeat(64),members:['shp','shx','dbf','prj'].map(ext=>({path:`flood/flood-25yr/Batangas/B.${ext}`,bytes:1,sha256:'e'.repeat(64)})),exportSha256:'a'.repeat(64)});
const automatedRecord=(overrides={})=>syntheticSource({usage:'demo',approval:{status:'demo-verified',reviewer:'automated NOAH demo pipeline',reviewedAt:'2026-10-28T00:00:00.000Z'},sourceFile:'prepared/flood/flood-25yr/Batangas/features.geojsonl',geometryProcessing:automatedProvenance(),...overrides});
test('v2 automated provenance accepted for demo record',()=>{
  assert.equal(validateSourceRecord(automatedRecord()).geometryProcessing.schemaVersion,2);
});
test('v2 automated provenance rejected when usage is not demo',()=>{
  assert.throws(()=>validateSourceRecord(automatedRecord({usage:undefined,approval:syntheticSource().approval})),/Automated geometry provenance requires demo usage/);
});
test('v2 unsafe provenance path rejected',()=>{
  const record=automatedRecord();record.geometryProcessing.prepareReport.file='../x.json';
  assert.throws(()=>validateSourceRecord(record),/Unsafe geometry provenance path/);
});
test('nested manifest with two flood scenarios validates',()=>{
  const manifest=withExtraScenario(syntheticManifest());
  assert.equal(validateManifest(manifest).hazards[0].scenarios.length,2);
});
test('duplicate scenario id within a hazard is rejected',()=>{
  const manifest=withExtraScenario(syntheticManifest());
  const second=manifest.hazards[0].scenarios[1];second.scenario=structuredClone(manifest.hazards[0].scenarios[0].scenario);second.sourceRecords[0].scenario=second.scenario;
  assert.throws(()=>validateManifest(manifest),/Duplicate scenario/);
});
test('default scenario must be one of the hazard scenarios',()=>{
  const manifest=syntheticManifest();manifest.hazards[1].defaultScenario='absent';
  assert.throws(()=>validateManifest(manifest),/Default scenario missing/);
  const assessment=syntheticAssessment();assessment.hazards[2].defaultScenario='absent';
  assert.throws(()=>validateAssessment(assessment),/Default scenario missing/);
});
test('hazard with zero scenarios is rejected',()=>{
  const manifest=syntheticManifest();manifest.hazards[1].scenarios=[];
  assert.throws(()=>validateManifest(manifest));
});
test('package in the wrong hazard entry is rejected',()=>{
  const manifest=syntheticManifest();manifest.hazards[1].scenarios[0].hazardId='flood';
  assert.throws(()=>validateManifest(manifest),/different hazard/);
});
test('nested assessment validates and keeps per-result time checks',()=>{
  assert.equal(validateAssessment(syntheticAssessment()).hazards[2].results[0].hazardId,'surge');
  const wrong=syntheticAssessment();wrong.hazards[0].results[0].assessedAt='2026-10-05T00:00:00.000Z';
  assert.throws(()=>validateAssessment(wrong),/query timestamp/);
});
test('nestByHazard groups flat items in hazard order with defaults',()=>{
  const item=(hazardId,id)=>({hazardId,scenario:{id}});
  const flat=[item('surge','ssa1'),item('flood','flood-5yr'),item('landslide','landslide'),item('flood','flood-100yr'),item('surge','ssa4')];
  const nested=nestByHazard(flat,{flood:'flood-100yr',landslide:'landslide',surge:'ssa4'},'scenarios');
  assert.deepEqual(nested.map(h=>[h.hazardId,h.defaultScenario,h.scenarios.map(s=>s.scenario.id)]),[['flood','flood-100yr',['flood-5yr','flood-100yr']],['landslide','landslide',['landslide']],['surge','ssa4',['ssa1','ssa4']]]);
  assert.deepEqual(flatScenarios(nested).map(packageKey),['flood:flood-5yr','flood:flood-100yr','landslide:landslide','surge:ssa1','surge:ssa4']);
  assert.equal(nestByHazard([syntheticResult()],{},'results')[0].results.length,1);
});
test('nestByHazard never guesses a default for a multi-scenario hazard',()=>{
  const item=(hazardId,id)=>({hazardId,scenario:{id}});
  const nested=nestByHazard([item('flood','flood-5yr'),item('flood','flood-100yr'),item('landslide','landslide')],{},'scenarios');
  assert.equal(nested[0].defaultScenario,undefined);
  assert.equal(nested[1].defaultScenario,'landslide');
});

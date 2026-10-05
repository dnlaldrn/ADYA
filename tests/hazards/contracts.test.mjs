import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest, validateAssessment, validateSourceRecord, validateRequest } from '../../shared/hazard-contract.mjs';
import { syntheticManifest, syntheticAssessment, syntheticSource } from '../helpers/hazard-fixtures.mjs';
test('manifest rejects unrelated product and unreviewed legend identities',()=>{
  const manifest=syntheticManifest();
  manifest.hazards[0].products[0]={...manifest.hazards[0].products[0],datasetId:'unrelated',url:'/hazard-products/synthetic-release/unrelated/product.pmtiles'};
  assert.throws(()=>validateManifest(manifest));
  const legend=syntheticManifest();legend.hazards[0].legend[0].displayClass='Unreviewed';
  assert.throws(()=>validateManifest(legend));
});
test('manifest rejects conflicting class ordering across reviewed component mappings',()=>{
 const manifest=syntheticManifest(),record=structuredClone(manifest.hazards[0].sourceRecords[0]);
 record.componentId='other-component';record.classMapping[0].paletteKey='4';
 manifest.hazards[0].sourceRecords.push(record);manifest.hazards[0].legend.push(...record.classMapping);
 assert.throws(()=>validateManifest(manifest),/class|palette|order/i);
});

test('manifest requires all three independent hazards and immutable products', () => {
  assert.equal(validateManifest(syntheticManifest()).hazards.length, 3);
  assert.throws(() => validateManifest(syntheticManifest({ hazards: [] })));
  const manifest = syntheticManifest(); manifest.hazards[2].hazardId = 'flood';
  assert.throws(() => validateManifest(manifest));
  const invalid = syntheticManifest(); invalid.hazards[0].products[0].url = '/current.pmtiles';
  assert.throws(() => validateManifest(invalid));
});
test('results require provenance, actual query time and explicit unknown source dates', () => {
  const response = syntheticAssessment(); assert.equal(validateAssessment(response).hazards[0].datasetDate, null);
  for (const key of Object.keys(response.hazards[0])) {
    const invalid = structuredClone(response); delete invalid.hazards[0][key];
    assert.throws(() => validateAssessment(invalid), key);
  }
  const wrong = syntheticAssessment(); wrong.hazards[0].state = 'loading'; assert.throws(() => validateAssessment(wrong));
  wrong.hazards[0].state = 'unavailable'; assert.throws(() => validateAssessment(wrong));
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

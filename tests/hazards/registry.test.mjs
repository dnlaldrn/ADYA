import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewSource } from '../../server/hazards/registry.mjs';
import { syntheticSource, syntheticEvidence } from '../helpers/hazard-fixtures.mjs';
import { matchClass, resolveComponent } from '../../server/hazards/assess.mjs';
test('overlapping class predicates cannot choose a classification by array order',()=>{
  const record=syntheticSource();record.classMapping[1].values={code:'A',subtype:'x'};
  assert.equal(reviewSource(record,syntheticEvidence).approved,false);
  assert.equal(matchClass({code:'A',subtype:'x'},record.classMapping),undefined);
  assert.equal(resolveComponent({coverage:true,nodata:false,features:[{feature_id:'f',attributes:{code:'A',subtype:'x'}}]},record).state,'unavailable');
});

test('source approval requires retained verified evidence and explicit terms', () => {
  assert.equal(reviewSource(syntheticSource(), syntheticEvidence).approved, true);
  for (const overrides of [{ reuseTerms: null }, { crs: null }, { comparisonEvidence: [] }, { metadataDocuments: [] }, { coverage: { evidenceRefs: [] } }, { scenario: { id: 'ph_ssh_ssa4', meaning: null } }]) assert.equal(reviewSource(syntheticSource(overrides), syntheticEvidence).approved, false);
  assert.equal(reviewSource(syntheticSource(), []).approved, false);
});
test('undocumented mapping or aggregation cannot clear review', () => {
  assert.equal(reviewSource(syntheticSource({ classMapping: [] }), syntheticEvidence).approved, false);
  assert.equal(reviewSource(syntheticSource({ rules: { noIntersectionClass: { classification: 'little to none', evidenceRefs: [] }, overlapResolution: null, nodataPrecedence: null } }), syntheticEvidence).approved, false);
});
test('unverified included landslide subtype stays blocked and missing dates stay unknown', () => {
  assert.equal(reviewSource(syntheticSource({ hazardId: 'landslide', applicability: { status: 'unverified', evidenceRefs: [] } }), syntheticEvidence).approved, false);
  const source = syntheticSource({ datasetDate: null, publisherVersion: null, resolution: null });
  assert.equal(reviewSource(source, syntheticEvidence).approved, true);
  assert.equal(source.datasetDate, null);
});

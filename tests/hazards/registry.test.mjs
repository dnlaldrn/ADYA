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
import { layerFamilyFor } from '../../server/hazards/registry.mjs';
test('layer family follows the NOAH scenario',()=>{
  assert.equal(layerFamilyFor('flood','flood-25yr'),'ph_fh_25yr');
  assert.equal(layerFamilyFor('flood','flood-5yr'),'ph_fh_5yr');
  assert.equal(layerFamilyFor('surge','ssa2'),'ph_ssh_ssa2');
  assert.equal(layerFamilyFor('landslide','landslide'),'ph_lh');
});
test('flood record with mismatched scenario family is blocked',()=>{
  const record=syntheticSource({scenario:{id:'flood-5yr',meaning:'5-year rain return period',evidenceRef:'synthetic-document'},layerFamily:'ph_fh_100yr'});
  const result=reviewSource(record,syntheticEvidence);
  assert.equal(result.approved,false);
  assert.ok(result.blockers.includes('layer family must match scenario'));
  assert.equal(reviewSource(syntheticSource({scenario:{id:'ssa4',meaning:'m',evidenceRef:'synthetic-document'},hazardId:'surge',layerFamily:'ph_ssh_ssa4'}),syntheticEvidence).approved,true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { syntheticSource,syntheticEvidence,syntheticManifest,syntheticAssessment } from '../helpers/hazard-fixtures.mjs';
import { flatScenarios } from '../../shared/hazard-contract.mjs';
import { validateAssessment } from '../../shared/hazard-contract.mjs';
import { reviewSource } from '../../server/hazards/registry.mjs';
import { validateCandidate } from '../../server/hazards/releases.mjs';
import { validateAcceptanceReview } from '../../tools/hazards/geometry-acceptance-contract.mjs';
import { acceptanceInventory,acceptanceReview } from '../helpers/geometry-acceptance-fixtures.mjs';
import { resolveComponent,combineHazard,assessReleasePoint } from '../../server/hazards/assess.mjs';

test('demo permits unknown coverage/applicability while retaining attribution and use gates',()=>{
  const record=syntheticSource({usage:'demo',coverage:null,applicability:{status:'unverified',evidenceRefs:[]},approval:{status:'demo-verified',reviewer:'Automated demo evidence checks',reviewedAt:'2026-10-05T00:00:00Z'}});
  assert.equal(reviewSource(record,syntheticEvidence).approved,true);
  assert.equal(reviewSource({...record,reuseTerms:{redistributionAllowed:false,evidenceRefs:[]}},syntheticEvidence).approved,false);
  assert.equal(reviewSource({...record,usage:undefined},syntheticEvidence).approved,false);
});
test('demo keeps known conflicts ambiguous even when evaluated coverage is unknown',()=>{
  const record=syntheticSource({usage:'demo'}),matches={coverage:false,nodata:false,features:[{feature_id:'0',attributes:{code:'A'}},{feature_id:'1',attributes:{code:'B'}}]};
  const result=resolveComponent(matches,record);assert.equal(result.reason,'ambiguous_overlap');assert.equal(result.classification,null);assert.equal(result.coverageStatus,'unverified_at_point');
  const mapped=resolveComponent({...matches,features:matches.features.slice(0,1)},record);
  assert.equal(mapped.state,'available');assert.equal(mapped.classification,'Synthetic A');assert.equal(mapped.coverageStatus,'unverified_at_point');assert.equal(mapped.classificationBasis,'demo_source_map');
});

test('demo coverage bypass never invents absence classes or overrides nodata and unsupported values',()=>{
  const record=syntheticSource({usage:'demo'});
  record.rules.noIntersectionClass={classification:'Synthetic A',evidenceRefs:['synthetic-document']};
  const matches={coverage:false,nodata:false,features:[]};
  assert.equal(resolveComponent(matches,record).classification,null);
  assert.equal(resolveComponent(matches,record).reason,'coverage_unverified');
  assert.equal(resolveComponent({...matches,nodata:true},record).reason,'explicit_nodata');
  assert.equal(resolveComponent({...matches,features:[{feature_id:'0',attributes:{code:'UNKNOWN'}}]},record).reason,'unsupported_classification');
  assert.equal(resolveComponent({...matches,nodata:true,features:[{feature_id:'0',attributes:{code:'A'}}]},record).reason,'ambiguous_overlap');
  assert.equal(resolveComponent({...matches,features:[{feature_id:'0',attributes:{code:'A'}}]},syntheticSource()).reason,'coverage_unverified');
});

test('demo API returns source-map levels with unverified coverage and a demo contract discriminator',async()=>{
  const manifest=syntheticManifest();for(const pkg of flatScenarios(manifest.hazards))pkg.sourceRecords[0].usage='demo';
  const context={demo:true,releaseId:manifest.releaseId,boundaryId:'synthetic-boundary',hazardPackages:flatScenarios(manifest.hazards)};
  const store={isEligible:async()=>true,queryComponent:async()=>({coverage:false,nodata:false,features:[{feature_id:'0',attributes:{code:'A'}}]})};
  const result=await assessReleasePoint({latitude:0.5,longitude:0.5},context,{store});
  assert.equal(result.usage,'demo');
  for(const hazard of flatScenarios(result.hazards)){assert.equal(hazard.state,'available');assert.equal(hazard.classification,'Synthetic A');assert.equal(hazard.coverageStatus,'unverified_at_point');assert.equal(hazard.classificationBasis,'demo_source_map');}
  const withoutDemo=structuredClone(result);delete withoutDemo.usage;
  assert.throws(()=>validateAssessment(withoutDemo),/demo/i);
  const publicResult=syntheticAssessment();publicResult.hazards[0].results[0].coverageStatus='unverified_at_point';
  assert.throws(()=>validateAssessment(publicResult),/supported classification/);
});
test('demo retains incomplete-rule and cross-component conflicts with unknown coverage',()=>{
  const a=syntheticSource({usage:'demo',componentId:'a'}),b=syntheticSource({usage:'demo',componentId:'b'});
  const matches=code=>({coverage:false,nodata:false,features:[{feature_id:'0',attributes:{code}}]});
  const outcomes=[resolveComponent(matches('A'),a),resolveComponent(matches('B'),b)];
  const result=combineHazard(outcomes,{hazardId:'flood',sourceRecords:[a,b],limitations:[]},'2026-10-05T00:00:00Z');assert.equal(result.reason,'ambiguous_overlap');assert.equal(result.coverageStatus,'unverified_at_point');assert.equal(result.classification,null);
  a.rules.overlapResolution={priority:['Synthetic A'],evidenceRefs:['synthetic-document']};assert.equal(resolveComponent({...matches('A'),features:[...matches('A').features,...matches('B').features]},a).reason,'ambiguous_overlap');
});
test('explicit demo acceptance records automated authority without fabricating GIS sign-off',()=>{
  const inventory=acceptanceInventory(),review=acceptanceReview(inventory,true);review.usage='demo';for(const s of review.sources)s.reviewer='Automated demo geometry checks';
  assert.equal(validateAcceptanceReview(review,inventory).usage,'demo');
});
test('a real-source demo candidate cannot authorize public publication',async()=>{
  const result=await validateCandidate('demo',{store:{getReleaseContext:async()=>({demo:true,synthetic:false,hazardPackages:[]})}});
  assert.ok(result.blockers.some(b=>/demo/i.test(b)));
});

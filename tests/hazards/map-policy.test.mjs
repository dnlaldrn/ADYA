import test from 'node:test';
import assert from 'node:assert/strict';
import { syntheticSource } from '../helpers/hazard-fixtures.mjs';

const context=demo=>({releaseId:'test',boundaryId:'boundary',demo,hazardPackages:[{hazardId:'flood',sourceRecords:[syntheticSource({componentId:'component'})]}]});
const conflict={componentA:'component',componentB:'component',featureA:'0',featureB:'1',attributesA:{code:'A'},attributesB:{code:'B'},dimensions:[2],area:1};
test('unruled real conflict blocks; demo retains ambiguity and never invents priority',async()=>{
  const {inspectMapPolicy}=await import('../../tools/hazards/map-policy.mjs');const store={pool:{query:async()=>({rows:[conflict]})}};
  assert.equal((await inspectMapPolicy({store,context:context(false),displayConfig:{}})).blockers.length,1);
  const policy=await inspectMapPolicy({store,context:context(true),displayConfig:{}});assert.equal(policy.blockers.length,0);assert.equal(policy.inventory[0].resolution,'ambiguous');
});
test('fully ambiguous cross-component sources retain products and display geometry is evaluated once',async()=>{
  const {displayFeatures}=await import('../../tools/hazards/map-policy.mjs');const c=context(true),record=syntheticSource({componentId:'other'});c.hazardPackages[0].sourceRecords.push(record);let query;
  const store={pool:{query:async(sql)=>{if(sql.includes('a JOIN hazard_features'))return {rows:[{geometry:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,0]]]}}]};query=sql;return {rows:[]};}}};
  const features=await displayFeatures({store,context:c,record,kind:'hazard',policy:{inventory:[{...conflict,componentB:'other',resolution:'ambiguous'}]}});
  assert.equal(features[0].properties.displayAmbiguity,true);assert.match(query,/MATERIALIZED/);assert.equal(query.split('ST_Difference(').length-1,1);
});
test('verified pair polygons supply exact ambiguity without repeating expensive pair intersections',async()=>{
  const {displayFeatures}=await import('../../tools/hazards/map-policy.mjs'),record=syntheticSource({componentId:'component'}),overlapGeometry={type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,0]]]};let calls=0;
  const features=await displayFeatures({store:{pool:{query:async()=>{if(calls++)throw Error('Repeated pair intersection');return {rows:[]};}}},context:context(true),record,kind:'hazard',policy:{inventory:[{...conflict,resolution:'ambiguous',overlapGeometry}]}});
  assert.equal(calls,1);assert.deepEqual(features[0].geometry,overlapGeometry);assert.equal(features[0].properties.displayAmbiguity,true);
});
test('same-class contacts and complete documented priorities retain exact classification rules',async()=>{
  const {inspectMapPolicy}=await import('../../tools/hazards/map-policy.mjs');const store={pool:{query:async()=>({rows:[{...conflict,dimensions:[0,1],area:0}]})}};
  const policy=await inspectMapPolicy({store,context:context(false),displayConfig:{}});assert.equal(policy.inventory[0].resolution,'preserve-contact');assert.equal(policy.blockers.length,0);
  const c=context(false);c.hazardPackages[0].sourceRecords[0].rules.overlapResolution={priority:['Synthetic B','Synthetic A'],evidenceRefs:['synthetic-document']};store.pool.query=async()=>({rows:[conflict]});assert.equal((await inspectMapPolicy({store,context:c,displayConfig:{}})).inventory[0].resolution,'documented-rule');
  c.hazardPackages[0].sourceRecords[0].rules.overlapResolution.priority=['Synthetic B'];assert.equal((await inspectMapPolicy({store,context:c,displayConfig:{}})).blockers.length,1);
});

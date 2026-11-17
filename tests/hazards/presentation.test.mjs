import { test } from 'node:test';
import assert from 'node:assert/strict';
import { presentHazard, buildLegend, shortenAttribution } from '../../src/resident/presentation.js';
import { syntheticManifest, syntheticResult, withExtraScenario } from '../helpers/hazard-fixtures.mjs';

test('short credits preserve source names and licenses without changing other attributions', () => {
  const original = 'HDX Philippines COD-AB administrative boundaries, CC BY-IGO; catalog attribution retained. | DOST-Project NOAH, UP NOAH and contributors. ODbL; original source readme citations retained.';
  assert.equal(shortenAttribution(original), 'HDX Philippines COD-AB (CC BY-IGO) | DOST-Project NOAH, UP NOAH & contributors (ODbL)');
  assert.equal(shortenAttribution('Other agency · License text'), 'Other agency · License text');
});
test('presentation preserves unknown dates, source meaning and factual merged landslide title', () => {
  const view=presentHazard(syntheticResult({hazardId:'landslide'}),'en');
  assert.equal(view.title,'Landslide susceptibility'); assert.equal(view.details['Dataset date'],'Not supplied by source');
  assert.equal(view.label,'Synthetic A hazard level');
  assert.equal(presentHazard(syntheticResult({state:'unavailable',reason:'ambiguous_overlap',classification:null}),'en').label,'Unavailable');
});
test('legend contains only source-approved labels in documented order', () => {
  const legend=buildLegend(syntheticManifest(),'surge');
  assert.deepEqual(legend.map(item=>item.displayClass),['Synthetic A','Synthetic B']);
  assert.ok(!legend.some(item=>/meter|high|little to none/i.test(item.displayClass)));
});

function demoPoint(codes = ['A']) {
  const pkg = syntheticManifest().hazards[0].scenarios[0];
  pkg.sourceRecords[0].usage = 'demo';
  const record = pkg.sourceRecords[0];
  const result = syntheticResult({ state: 'unavailable', reason: 'coverage_unverified', classification: null, coverageStatus: 'unverified_at_point', sourceClassifications: codes.map((code, i) => ({ componentId: record.componentId, datasetId: record.datasetId, datasetVersion: record.datasetVersion, featureId: String(i), values: { code } })) });
  return { pkg, result };
}

test('demo shows mapped source level while preserving unsupported coverage', () => {
  const { pkg, result } = demoPoint(['A', 'A']);
  const view = presentHazard(result, 'en', pkg);
  assert.equal(view.label, 'Synthetic A hazard level');
  assert.equal(view.paletteKey, '1');
  assert.match(view.description, /Coverage at this point has not been verified/);
  assert.equal(result.classification, null);
  assert.equal(result.state, 'unavailable');
});

test('available demo source-map classification keeps its caveat and source indicator',()=>{
  const {pkg,result}=demoPoint();
  Object.assign(result,{state:'available',reason:null,classification:'Synthetic A',classificationBasis:'demo_source_map'});
  const view=presentHazard(result,'en',pkg);
  assert.equal(view.label,'Synthetic A hazard level');assert.equal(view.indicator,'source');assert.equal(view.paletteKey,'1');
  assert.match(view.description,/Coverage at this point has not been verified/);
});

test('Filipino source-map descriptions retain the coverage caveat for current and legacy results', () => {
  for (const modern of [false, true]) {
    const { pkg, result } = demoPoint();
    if (modern) Object.assign(result, { state: 'available', reason: null, classification: 'Synthetic A', classificationBasis: 'demo_source_map' });
    const view = presentHazard(result, 'fil', pkg);
    assert.equal(view.indicator, 'source');
    assert.equal(view.label, 'Synthetic A na antas ng hazard');
    assert.equal(view.paletteKey, '1');
    assert.equal(view.description, 'Antas mula sa pinagmulang mapa sa napiling punto. Hindi pa nabeberipika ang saklaw ng datos sa puntong ito.');
  }
});

test('conflicting demo source levels stay ambiguous with every contributing level shown', () => {
  const { pkg, result } = demoPoint(['B', 'A']);
  result.reason = 'ambiguous_overlap';
  const view = presentHazard(result, 'en', pkg);
  assert.equal(view.label, 'Ambiguous');
  assert.equal(view.paletteKey, null);
  assert.match(view.description, /Synthetic A, Synthetic B/);
});

test('missing, unsupported, mismatched and non-demo evidence cannot create a mapped level', () => {
  for (const codes of [[], ['UNKNOWN'], ['A', 'UNKNOWN']]) {
    const { pkg, result } = demoPoint(codes);
    assert.equal(presentHazard(result, 'en', pkg).label, 'Unknown');
  }
  for (const change of [({ pkg }) => { delete pkg.sourceRecords[0].usage; }, ({ result }) => { result.sourceClassifications[0].datasetVersion = 'b'.repeat(64); }, ({ result }) => { result.reason = 'outside_pilot'; }, ({ result }) => { result.state = 'error'; result.reason = 'query_failed'; }]) {
    const point = demoPoint(); change(point);
    assert.notEqual(presentHazard(point.result, 'en', point.pkg).indicator, 'source');
  }
});

test('legend follows the selected scenario package',()=>{
  const manifest=withExtraScenario(syntheticManifest());manifest.hazards[0].scenarios[1].legend=[{...manifest.hazards[0].scenarios[1].legend[1]}];
  assert.deepEqual(buildLegend(manifest,'flood','synthetic-scenario-2').map(i=>i.displayClass),['Synthetic B']);
  assert.deepEqual(buildLegend(manifest,'flood').map(i=>i.displayClass),['Synthetic A','Synthetic B']);
});
test('Very low inside verified coverage keeps a safety caveat and no colour',()=>{
  const pkg=syntheticManifest().hazards[0].scenarios[0];
  pkg.sourceRecords[0].rules.noIntersectionClass={classification:'Very low',evidenceRefs:['synthetic-document']};
  const view=presentHazard(syntheticResult({classification:'Very low',coverageStatus:'supported_at_point'}),'en',pkg);
  assert.equal(view.label,'Very low hazard level');
  assert.equal(view.indicator,'none');
  assert.equal(view.paletteKey,null);
  assert.match(view.description,/no hazard zone at this point, so the risk is very low/);
  assert.match(view.description,/not a guarantee of safety/);
});
test('legend lists Very low first when the source documents it for blank areas',()=>{
  const manifest=syntheticManifest();manifest.hazards[0].scenarios[0].sourceRecords[0].rules.noIntersectionClass={classification:'Very low',evidenceRefs:['synthetic-document']};
  const legend=buildLegend(manifest,'flood');
  assert.deepEqual(legend.map(e=>e.displayClass),['Very low','Synthetic A','Synthetic B']);
  assert.equal(legend[0].veryLow,true);
  assert.deepEqual(buildLegend(syntheticManifest(),'flood').map(e=>e.displayClass),['Synthetic A','Synthetic B']);
});

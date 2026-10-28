import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installMapProducts } from '../../src/resident/mapProducts.js';
import { syntheticManifest, withExtraScenario } from '../helpers/hazard-fixtures.mjs';
import { flatScenarios } from '../../shared/hazard-contract.mjs';
import { expression } from '@maplibre/maplibre-gl-style-spec';
test('repeated display classes across original values produce a valid color expression',()=>{
  const manifest=syntheticManifest(),map=fakeMap();
  manifest.hazards[0].scenarios[0].legend.push({...manifest.hazards[0].scenarios[0].legend[0],values:{code:'C'}});
  installMapProducts(map,manifest);
  const layer=[...map.layers.values()].find(item=>item.id.includes('-flood-')&&item.paint['fill-color']);
  const checked=expression.createExpression(layer.paint['fill-color'],{type:'color'});
  assert.equal(checked.result,'success',JSON.stringify(checked.value));
});
function fakeMap() {
  const sources=new Map(),layers=new Map(),events={};
  return {sources,layers,events,addSource:(id,value)=>sources.set(id,value),addLayer:value=>layers.set(value.id,value),getSource:id=>sources.get(id),getLayer:id=>layers.get(id),setLayoutProperty:(id,name,value)=>{layers.get(id).layout[name]=value;},removeLayer:id=>layers.delete(id),removeSource:id=>sources.delete(id),on:(name,fn)=>{events[name]=fn;},off:name=>{delete events[name];},getStyle:()=>({layers:[]}),hasImage:()=>true};
}
test('demo ambiguity uses a separate patterned display state without inventing a source class',()=>{
  const manifest=syntheticManifest(),map=fakeMap();for(const h of flatScenarios(manifest.hazards))for(const r of h.sourceRecords){r.usage='demo';r.approval.status='demo-verified';}
  const products=installMapProducts(map,manifest);products.setVisible('flood');
  const ambiguity=[...map.layers.values()].find(l=>l.id.endsWith('-ambiguity')&&l.id.includes('-flood-'));assert.ok(ambiguity);assert.equal(ambiguity.layout.visibility,'visible');assert.equal(ambiguity.paint['fill-pattern'],'adya-ambiguity-pattern');assert.equal(manifest.hazards[0].scenarios[0].legend.some(e=>e.displayClass==='Ambiguous'),false);
});
test('one failed component stays failed when another component finishes loading', () => {
  const manifest=syntheticManifest(),map=fakeMap(),statuses=[];
  manifest.hazards[0].scenarios[0].products.push({...manifest.hazards[0].scenarios[0].products[0],componentId:'extra-coverage',kind:'coverage'});
  installMapProducts(map,manifest,{onStatus:(id,state)=>statuses.push([id,state])});
  const ids=[...map.sources.keys()].filter(id=>id.includes('-flood-'));
  map.events.error({sourceId:ids[0]});
  map.events.sourcedata({sourceId:ids[1],isSourceLoaded:true});
  assert.deepEqual(statuses.at(-1),['flood','error']);
});
test('partial map installation removes its sources and layers on failure', () => {
  const map=fakeMap();let count=0;
  map.addLayer=value=>{if(++count===2)throw new Error('Synthetic failure');map.layers.set(value.id,value);};
  assert.throws(()=>installMapProducts(map,syntheticManifest()));
  assert.equal(map.sources.size,0);assert.equal(map.layers.size,0);
});
test('map products reference one release and exclusively display one hazard', () => {
  const sources=new Map(), layers=new Map();
  const map={ addSource:(id,value)=>sources.set(id,value),addLayer:value=>layers.set(value.id,value),getSource:id=>sources.get(id),getLayer:id=>layers.get(id),setLayoutProperty:(id,name,value)=>{layers.get(id).layout[name]=value;},removeLayer:id=>layers.delete(id),removeSource:id=>sources.delete(id),on(){},off(){},getStyle:()=>({layers:[]}),hasImage:()=>true };
  const products=installMapProducts(map,syntheticManifest(),{onStatus(){}});
  products.setVisible('landslide');
  const visible=[...layers.values()].filter(layer=>layer.type==='fill'&&layer.layout.visibility==='visible');
  assert.equal(visible.length,1);assert.ok(visible[0].id.includes('landslide'));
  assert.ok([...sources.values()].every(source=>source.url.includes('synthetic-release')));
  products.dispose();assert.equal(sources.size,0);assert.equal(layers.size,0);
});

test('only the selected scenario layers of the active hazard are visible',()=>{
  const map=fakeMap(),manifest=withExtraScenario(withExtraScenario(syntheticManifest()),'synthetic-scenario-3');
  const products=installMapProducts(map,manifest);
  products.setVisible('flood','synthetic-scenario-2');
  const visible=[...map.layers.values()].filter(l=>l.type==='fill'&&l.layout.visibility==='visible').map(l=>l.id);
  assert.equal(visible.length,1);assert.ok(visible[0].includes('-flood-synthetic-scenario-2-'));
  products.setVisible('flood');
  assert.ok([...map.layers.values()].filter(l=>l.type==='fill'&&l.layout.visibility==='visible').every(l=>l.id.includes('-flood-synthetic-scenario-')&&!/scenario-[23]-/.test(l.id)));
});
test('load status counts only the selected scenario of a hazard',()=>{
  const map=fakeMap(),statuses=[],manifest=withExtraScenario(syntheticManifest());
  const products=installMapProducts(map,manifest,{onStatus:(id,state)=>statuses.push([id,state])});
  const ids=[...map.sources.keys()],defaultId=ids.find(id=>id.includes('-flood-synthetic-scenario-')&&!id.includes('scenario-2')),otherId=ids.find(id=>id.includes('-flood-synthetic-scenario-2-'));
  map.events.error({sourceId:otherId});
  map.events.sourcedata({sourceId:defaultId,isSourceLoaded:true});
  assert.deepEqual(statuses.filter(([id])=>id==='flood').at(-1),['flood','available']);
  products.setVisible('flood','synthetic-scenario-2');
  assert.deepEqual(statuses.at(-1),['flood','error']);
});
test('verified coverage with a Very low rule draws as a pale fill beneath the hazard colours',async()=>{
  const {veryLowPalette}=await import('../../src/resident/mapProducts.js');
  const manifest=syntheticManifest(),pkg=manifest.hazards[0].scenarios[0],record=pkg.sourceRecords[0];
  record.rules.noIntersectionClass={classification:'Very low',evidenceRefs:['synthetic-document']};
  pkg.products.push({...pkg.products[0],componentId:`${record.componentId}-coverage`,kind:'coverage',url:pkg.products[0].url.replace('.pmtiles','-coverage.pmtiles')});
  const map=fakeMap(),order=[];const add=map.addLayer;map.addLayer=(value,before)=>{order.push([value.id,before]);add(value,before);};
  installMapProducts(map,manifest);
  const coverage=[...map.layers.values()].find(l=>l.id.endsWith(`${record.componentId}-coverage`));
  const hazard=[...map.layers.values()].find(l=>l.id.endsWith(record.componentId)&&l.paint['fill-color']);
  assert.equal(coverage.paint['fill-color'],veryLowPalette.flood);
  assert.equal(coverage.paint['fill-pattern'],undefined);
  assert.equal(order.find(([id])=>id===coverage.id)[1],hazard.id,'coverage is inserted below its hazard layer');
});

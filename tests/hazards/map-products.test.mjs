import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installMapProducts } from '../../src/resident/mapProducts.js';
import { syntheticManifest } from '../helpers/hazard-fixtures.mjs';
import { expression } from '@maplibre/maplibre-gl-style-spec';
test('repeated display classes across original values produce a valid color expression',()=>{
  const manifest=syntheticManifest(),map=fakeMap();
  manifest.hazards[0].legend.push({...manifest.hazards[0].legend[0],values:{code:'C'}});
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
  const manifest=syntheticManifest(),map=fakeMap();for(const h of manifest.hazards)for(const r of h.sourceRecords){r.usage='demo';r.approval.status='demo-verified';}
  const products=installMapProducts(map,manifest);products.setVisible('flood');
  const ambiguity=[...map.layers.values()].find(l=>l.id.endsWith('-ambiguity')&&l.id.includes('-flood-'));assert.ok(ambiguity);assert.equal(ambiguity.layout.visibility,'visible');assert.equal(ambiguity.paint['fill-pattern'],'adya-ambiguity-pattern');assert.equal(manifest.hazards[0].legend.some(e=>e.displayClass==='Ambiguous'),false);
});
test('one failed component stays failed when another component finishes loading', () => {
  const manifest=syntheticManifest(),map=fakeMap(),statuses=[];
  manifest.hazards[0].products.push({...manifest.hazards[0].products[0],componentId:'extra-coverage',kind:'coverage'});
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

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { syntheticArchive } from '../helpers/map-fixtures.mjs';
import { readArchiveSample } from '../../tools/hazards/validate-release.mjs';
test('independent decoder reads synthetic PMTiles v3 and preserves class/source attributes',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'adya-decode-'));
  try {
    const file=path.join(root,'fixture.pmtiles');await writeFile(file,syntheticArchive('hazards',{displayClass:'Synthetic A',componentId:'test-component',sourceFeatureId:'test-feature',code:'A'}));
    const decoded=await readArchiveSample(file,{z:0,x:0,y:0,sourceLayer:'hazards'});
    assert.equal(decoded.header.specVersion,3);assert.equal(decoded.features[0].properties.code,'A');
    assert.equal(decoded.features[0].properties.componentId,'test-component');
    assert.equal(decoded.features[0].properties.displayClass,'Synthetic A');
  }finally{await rm(root,{recursive:true,force:true});}
});

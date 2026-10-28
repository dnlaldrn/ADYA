import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { finalizeArtifacts } from '../../tools/hazards/publish-release.mjs';
import { sha256 } from '../../tools/hazards/files.mjs';
test('failed artifact copy exposes no partial public release and permits a retry',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'adya-publish-'));
  try {
    const input=path.join(root,'private'),output=path.join(root,'public');
    await mkdir(path.join(input,'dataset'),{recursive:true});await writeFile(path.join(input,'dataset','a.pmtiles'),'test-only');
    const manifest={releaseId:'test-release',hazards:[{scenarios:[{products:[{datasetId:'dataset',componentId:'a'},{datasetId:'dataset',componentId:'b'}]}]}],pilotBoundary:{product:{datasetId:'dataset',componentId:'boundary'}}};
    for(const product of [...manifest.hazards[0].scenarios[0].products,manifest.pilotBoundary.product])product.sha256=sha256(Buffer.from('test-only'));
    await assert.rejects(finalizeArtifacts(manifest,{directory:input,publishedRoot:output}));
    assert.deepEqual(await readdir(output),[]);
    await writeFile(path.join(input,'dataset','b.pmtiles'),'test-only');await writeFile(path.join(input,'dataset','boundary.pmtiles'),'test-only');
    await finalizeArtifacts(manifest,{directory:input,publishedRoot:output});
    assert.equal(await readFile(path.join(output,'test-release','dataset','a.pmtiles'),'utf8'),'test-only');
    await finalizeArtifacts(manifest,{directory:input,publishedRoot:output});
    await writeFile(path.join(input,'dataset','a.pmtiles'),'changed');
    await assert.rejects(finalizeArtifacts(manifest,{directory:input,publishedRoot:output}));
  } finally {await rm(root,{recursive:true,force:true});}
});
test('changed source bytes cannot be renamed under a validated manifest hash',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'adya-hash-'));
 try {
  const directory=path.join(root,'private'),publishedRoot=path.join(root,'public');await mkdir(path.join(directory,'dataset'),{recursive:true});
  await writeFile(path.join(directory,'dataset','boundary.pmtiles'),'changed bytes');
  const manifest={releaseId:'test-release',hazards:[],pilotBoundary:{product:{datasetId:'dataset',componentId:'boundary',sha256:sha256(Buffer.from('validated bytes'))}}};
  await assert.rejects(finalizeArtifacts(manifest,{directory,publishedRoot}),/hash|bytes/i);
  assert.deepEqual(await readdir(publishedRoot),[]);
 }finally{await rm(root,{recursive:true,force:true});}
});

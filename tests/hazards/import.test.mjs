import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { importCandidate } from '../../tools/hazards/import-release.mjs';
import { syntheticSource } from '../helpers/hazard-fixtures.mjs';
import { sha256 } from '../../tools/hazards/files.mjs';
test('unverified import is quarantined before tools or database mutations', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'adya-import-'));
  try {
    await writeFile(path.join(root, 'record.json'), JSON.stringify(syntheticSource()));
    await writeFile(path.join(root, 'evidence.json'), '[]');
    let toolCalls = 0;
    const result = await importCandidate({ releaseId: 'synthetic', recordPaths: [path.join(root, 'record.json')], sourceRoot: root, outputRoot: root }, { store: {}, runTool: () => { toolCalls++; } });
    assert.equal(result.status, 'quarantined'); assert.equal(toolCalls, 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('checksum mismatch cannot import even with structurally complete evidence', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'adya-import-'));
  try {
    const bytes = Buffer.from('Synthetic evidence, not source approval');
    await writeFile(path.join(root, 'doc'), bytes);
    await writeFile(path.join(root, 'evidence.json'), JSON.stringify([{ id: 'synthetic-document', path: 'doc', sha256: sha256(bytes) }]));
    await writeFile(path.join(root, 'synthetic.geojson'), '{}');
    await writeFile(path.join(root, 'record.json'), JSON.stringify(syntheticSource()));
    const result = await importCandidate({ releaseId: 'synthetic', recordPaths: [path.join(root, 'record.json')], sourceRoot: root, outputRoot: root }, { store: {} });
    assert.equal(result.status, 'quarantined');
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('offline import rejects location parameters', async () => {
  await assert.rejects(() => importCandidate({ releaseId: 'test', latitude: 1 }, {}), /offline/);
});
test('multifile source is quarantined before GDAL can read unverified sidecars',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'adya-sidecar-'));
 try {
  const doc=Buffer.from('Synthetic evidence only'),source=Buffer.from('Synthetic .shp bytes');
  await writeFile(path.join(root,'doc'),doc);await writeFile(path.join(root,'source.shp'),source);
  await writeFile(path.join(root,'evidence.json'),JSON.stringify([{id:'synthetic-document',path:'doc',sha256:sha256(doc)}]));
  await writeFile(path.join(root,'record.json'),JSON.stringify(syntheticSource({sourceFile:'source.shp',sha256:sha256(source)})));
  let tools=0;
  const result=await importCandidate({releaseId:'synthetic',recordPaths:[path.join(root,'record.json')],sourceRoot:root,outputRoot:root},{store:{},runTool:()=>{tools++;throw new Error('Would read sidecars');}});
  assert.equal(result.status,'quarantined');assert.match(result.blockers.join(' '),/single.file|multifile|format/i);assert.equal(tools,0);
 }finally{await rm(root,{recursive:true,force:true});}
});

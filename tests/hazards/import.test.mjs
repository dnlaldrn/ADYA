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
import { groupPackages } from '../../tools/hazards/import-release.mjs';
const scenarioRecord=(hazardId,id,meaning=`${id} meaning`)=>syntheticSource({hazardId,componentId:`c-${hazardId}-${id}`,scenario:{id,meaning,evidenceRef:'synthetic-document'}});
const fiveScenarios=()=>[scenarioRecord('flood','flood-5yr'),scenarioRecord('flood','flood-100yr'),scenarioRecord('landslide','landslide'),scenarioRecord('surge','ssa1'),scenarioRecord('surge','ssa4')];
test('groupPackages makes one package per hazard scenario with unique datasets',()=>{
  const packages=groupPackages(fiveScenarios(),'r1',{flood:'flood-100yr',surge:'ssa4'});
  assert.deepEqual(packages.map(p=>`${p.hazardId}:${p.scenario.id}`),['flood:flood-5yr','flood:flood-100yr','landslide:landslide','surge:ssa1','surge:ssa4']);
  assert.deepEqual(packages.map(p=>p.datasetId),['flood-flood-5yr-r1','flood-flood-100yr-r1','landslide-landslide-r1','surge-ssa1-r1','surge-ssa4-r1']);
  assert.ok(packages.every(p=>p.sourceRecords.length===1&&p.sourceRecords[0].scenario.id===p.scenario.id));
});
test('groupPackages rejects a default that is not imported',()=>{
  assert.throws(()=>groupPackages(fiveScenarios(),'r1',{surge:'ssa9'}),/Default scenario missing/);
});
test('groupPackages rejects conflicting meanings for one scenario id',()=>{
  assert.throws(()=>groupPackages([...fiveScenarios(),scenarioRecord('flood','flood-5yr','other meaning')],'r1',{flood:'flood-100yr',surge:'ssa4'}),/Package scenario reconciliation required/);
});
test('groupPackages requires every hazard',()=>{
  assert.throws(()=>groupPackages(fiveScenarios().filter(r=>r.hazardId!=='landslide'),'r1',{}),/All three hazard source pipelines required/);
});
test('importer accepts default scenarios as an offline option',async()=>{
  await assert.rejects(()=>importCandidate({releaseId:'bad id!',defaultScenarios:{}},{}),/Invalid release identifier/);
});
test('groupPackages requires a configured default for every multi-scenario hazard',()=>{
  assert.throws(()=>groupPackages(fiveScenarios(),'r1',{flood:'flood-100yr'}),/Default scenario required for surge/);
  assert.equal(groupPackages(fiveScenarios(),'r1',{flood:'flood-100yr',surge:'ssa4'}).length,5,'single-scenario landslide needs no default');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, readFile, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { sha256 } from '../../tools/hazards/files.mjs';
import { validateResearchInputs, validateResearchResult } from '../../tools/hazards/geometry-research-contract.mjs';
import { runGeometryResearch } from '../../tools/hazards/geometry-research.mjs';
import { hashFile } from '../../tools/hazards/geometry-research.mjs';
import { access } from 'node:fs/promises';

export function inputs() {
  return { schemaVersion: 1, purpose: 'geometry-research', sources: ['flood','landslide','surge'].map(hazardId => ({
    sourceId: hazardId, hazardId, archive: `${hazardId}.zip`, sha256: sha256('archive'), layerMember: 'shape.shp', expectedCrs: 'EPSG:4326',
    members: ['shp','shx','dbf','prj'].map(ext => ({ path: `shape.${ext}`, bytes: 1, sha256: sha256('x') })),
  })) };
}
async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'geometry-research-'));
  const sourceRoot = path.join(root, 'sources'); await mkdir(sourceRoot);
  const config = inputs();
  for (const s of config.sources) await writeFile(path.join(sourceRoot, s.archive), 'archive');
  const inputsPath = path.join(root, 'inputs.json'); await writeFile(inputsPath, JSON.stringify(config));
  return { inputsPath, sourceRoot, outputRoot: path.join(root, 'outputs'), python: 'test-python' };
}
test('research inputs reject unknown keys, duplicates, unsafe paths, CRS and absent companions', () => {
  assert.equal(validateResearchInputs(inputs()).sources.length, 3);
  for (const change of [c => c.extra = true, c => c.sources[1].sourceId = 'flood', c => c.sources[0].hazardId = 'other',
    c => c.sources[0].archive = '../escape.zip', c => c.sources[0].archive = 'C:/escape.zip', c => c.sources[0].expectedCrs = 'EPSG:3857',
    c => c.sources[0].members.pop(), c => c.sources[0].members.push(c.sources[0].members[0]), c => c.sources[0].approved = true]) {
    const c = inputs(); change(c); assert.throws(() => validateResearchInputs(c));
  }
});
test('staging preserves bytes, creates exclusive runs and rejects overlap/existing destinations', async () => {
  const f = await fixture();
  let staged;
  const executeWorker = async (_python, args) => { staged = JSON.parse(await readFile(args[2], 'utf8')); return { exitCode: 1, stderr: 'stub', stdout: '' }; };
  const r = await runGeometryResearch(f, { executeWorker });
  assert.equal(r.runStatus, 'failed'); assert.equal(staged.sources.length, 3);
  assert.equal(await readFile(path.join(f.sourceRoot, 'flood.zip'), 'utf8'), 'archive');
  const second = await runGeometryResearch(f, { executeWorker }); assert.notEqual(r.runDirectory, second.runDirectory);
  await assert.rejects(runGeometryResearch({ ...f, outputRoot: f.sourceRoot }, { executeWorker }));
  await assert.rejects(runGeometryResearch({ ...f, outputRoot: path.join(f.sourceRoot, 'nested') }, { executeWorker }));
});
test('source symlink escape and checksum mutation never reach worker', async () => {
  const f = await fixture(); let called = false;
  const executeWorker = async () => { called = true; return { exitCode: 1 }; };
  await writeFile(path.join(f.sourceRoot, 'flood.zip'), 'mutated');
  await assert.rejects(runGeometryResearch(f, { executeWorker })); assert.equal(called, false);
  const outside = path.dirname(f.sourceRoot); const link = path.join(f.sourceRoot, 'escape');
  await symlink(outside, link, process.platform === 'win32' ? 'junction' : 'dir');
  const c = inputs(); c.sources[0].archive = 'escape/inputs.json'; await writeFile(f.inputsPath, JSON.stringify(c));
  await assert.rejects(runGeometryResearch(f, { executeWorker })); assert.equal(called, false);
});
test('existing output file and output symlink into originals cannot be overwritten', async()=>{
  const f=await fixture(); await writeFile(f.outputRoot,'user-file');
  await assert.rejects(runGeometryResearch(f)); assert.equal(await readFile(f.outputRoot,'utf8'),'user-file');
  const link=path.join(path.dirname(f.sourceRoot),'output-link');
  await symlink(f.sourceRoot,link,process.platform==='win32'?'junction':'dir');
  await assert.rejects(runGeometryResearch({...f,outputRoot:link}));
  assert.equal(await readFile(path.join(f.sourceRoot,'flood.zip'),'utf8'),'archive');
});
test('result cannot become an approval', () => {
  assert.throws(() => validateResearchResult({ schemaVersion: 1, purpose: 'geometry-research', approvalStatus: 'approved', releaseEligible: true }));
});
test('non-approval result rejects extra approval transitions', () => {
  assert.throws(()=>validateResearchResult({schemaVersion:1,purpose:'geometry-research',approvalStatus:'not-approved',releaseEligible:false,runStatus:'completed',findingsStatus:'comparison-only',inputHashes:{},toolVersions:{},settings:{},features:[],artifactHashes:{},approved:true}));
});

async function successfulWorker(_python, args, mutate, featureCount = 1) {
  const root = args[4]; const staged = JSON.parse(await readFile(args[2], 'utf8'));
  const files = Object.fromEntries(['attributes','originals','candidates','pieces','comparisons'].map(f => [f, []]));
  const sources = [];
  for (const s of staged.sources) {
    const features = [], attributeRows = [], overlaps = [];
    for (let id=0;id<featureCount;id++) {
    const lineage = {sourceId:s.sourceId, layer:'shape', featureId:String(id)};
    const ref = JSON.stringify([s.sourceId,'shape',String(id)]);
    const geometry = {type:'Polygon', coordinates: [[[0,0],[1,0],[1,1],[0,0]]]};
    const attrs = {fields:[{name:'class',type:0,subtype:0,width:1,precision:0,typeName:'Integer'}],values:[{type:0,state:'value',value:String(id+1)}]};
    attributeRows.push(attrs); files.attributes.push({...lineage,attributeRef:ref,...attrs});
    files.originals.push({...lineage,attributeRef:ref,geometry});
    for (const method of ['linework','structure']) {
      files.candidates.push({...lineage,method,attributeRef:ref,geometry});
      files.pieces.push({...lineage,method,pieceIndex:0,attributeRef:ref,geometry});
    }
    const prefix = `changes/${s.sourceId}-${id}`;
    const artifacts = ['linework-polygon-view','structure-polygon-view','linework-missing','linework-added','linework-collapsed','structure-missing','structure-added','structure-collapsed','symmetric-difference','valid-original-polygon-view'].map(name=>`${prefix}-${name}.geojson`);
    await mkdir(path.join(root,'changes'),{recursive:true});
    for (const file of artifacts) await writeFile(path.join(root,file),JSON.stringify({type:'GeometryCollection',geometries:[]}));
    const comparison = {...lineage,status:'completed',unresolved:false,units:{length:'degrees',area:'square degrees'},artifacts,failures:[],topologicallyEqual:true,symmetricDifferenceArea:0,
      differenceFile:`${prefix}-symmetric-difference.geojson`,polygons:{linework:`${prefix}-linework-polygon-view.geojson`,structure:`${prefix}-structure-polygon-view.geojson`},
      originalPolygonFile:`${prefix}-valid-original-polygon-view.geojson`,originalEquality:{linework:true,structure:true},
      linework:{linework:{missingEmpty:true,addedEmpty:true,missingLength:0,addedLength:0},structure:{missingEmpty:true,addedEmpty:true,missingLength:0,addedLength:0}},
      probes:[{coordinate:[0,0],construction:'boundary-normal',intersects:{linework:true,structure:true}}],collapsed:[]};
    files.comparisons.push(comparison);
    const feature = {...lineage,attributeRef:ref,original:{valid:true},candidates:{linework:{pieces:1,valid:true,empty:false,lowerDimensions:0},structure:{pieces:1,valid:true,empty:false,lowerDimensions:0}},comparison};
    features.push(feature);
    }
    if(featureCount===2) for(const method of ['linework','structure']) {
      const artifact=`changes/${s.sourceId}-0-1-${method}-overlap.geojson`, newOverlapArtifact=artifact.replace('-overlap.geojson','-new-overlap.geojson');
      for(const file of [artifact,newOverlapArtifact]) await writeFile(path.join(root,file),JSON.stringify({type:'GeometryCollection',geometries:[]}));
      overlaps.push({sourceId:s.sourceId,featureIds:['0','1'],method,groups:attributeRows,status:'completed',empty:true,area:0,units:'square degrees',newOverlapArea:0,newOverlapArtifact,artifact});
    }
    sources.push({sourceId:s.sourceId,featureCount,candidateCount:featureCount*2,pieceCount:featureCount*2,features,overlaps});
  }
  const worker = {toolVersions:{Python:'3.13.2',GDAL:'3.9.2',GEOS:'3.13.0',methodsVerified:true},settings:{linework:['METHOD=LINEWORK'],structure:['METHOD=STRUCTURE','KEEP_COLLAPSED=YES']},sources,comparisonFailures:[],artifactHashes:{}};
  if (mutate) await mutate({root,staged,files,worker});
  for (const [file, rows] of Object.entries(files)) await writeFile(path.join(root,`${file}.jsonl`), rows.map(r => JSON.stringify(r)).join('\n')+'\n');
  await writeFile(path.join(root,'visual-data.json'), JSON.stringify({panels:[]}));
  for (const file of [...Object.keys(files).map(f=>`${f}.jsonl`),'visual-data.json']) worker.artifactHashes[file] = await hashFile(path.join(root,file));
  for(const source of sources) for(const file of [...source.features.flatMap(f=>f.comparison.artifacts),...source.overlaps.flatMap(o=>[o.artifact,o.newOverlapArtifact])]) worker.artifactHashes[file]=await hashFile(path.join(root,file));
  await writeFile(path.join(root,'worker-result.json'),JSON.stringify(worker));
  return {exitCode:0,stdout:'',stderr:''};
}
test('complete agreement remains unapproved with hashed manifest written last', async () => {
  const f = await fixture(); const r = await runGeometryResearch(f,{executeWorker:successfulWorker});
  assert.equal(r.runStatus,'completed'); assert.equal(r.approvalStatus,'not-approved'); assert.equal(r.releaseEligible,false);
  assert.equal(r.findingsStatus,'comparison-only');
  for (const [file,hash] of Object.entries(r.artifactHashes)) assert.equal(await hashFile(path.join(r.runDirectory,file)),hash);
  assert.equal(JSON.parse(await readFile(path.join(r.runDirectory,'manifest.json'))).runStatus,'completed');
});
test('worker corruption, approval claims, missing accounting and required comparison failures fail closed', async () => {
  for (const mutate of [
    ({worker}) => worker.approvalStatus = 'approved',
    ({files}) => files.attributes[0].featureId = 'wrong',
    ({files}) => files.candidates[0].attributeRef = 'wrong',
    ({files}) => files.pieces[0].pieceIndex = 9,
    ({files}) => files.candidates.pop(),
    ({worker}) => worker.comparisonFailures.push('overlay failed'),
    ({worker}) => worker.settings.structure = ['METHOD=LINEWORK'],
    ({worker}) => worker.sources[0].featureCount = 3,
    async ({root,staged}) => writeFile(path.join(root,staged.sources[0].archive),'mutation'),
  ]) {
    const r = await runGeometryResearch(await fixture(),{executeWorker: (p,a) => successfulWorker(p,a,mutate)});
    assert.equal(r.runStatus,'failed',r.error); assert.equal(r.findingsStatus,'unresolved');
    await assert.rejects(access(path.join(r.runDirectory,'manifest.json'))); await access(path.join(r.runDirectory,'failure.json'));
  }
  const corrupt = await runGeometryResearch(await fixture(),{executeWorker: async (p,a) => {
    await successfulWorker(p,a); await writeFile(path.join(a[4],'attributes.jsonl'),'corrupt'); return {exitCode:0};
  }}); assert.equal(corrupt.runStatus,'failed');
});
test('worker crash and original mutation produce failure records without manifests', async () => {
  const f = await fixture();
  const r = await runGeometryResearch(f,{executeWorker: async () => { await writeFile(path.join(f.sourceRoot,'flood.zip'),'changed'); throw new Error('crash'); }});
  assert.equal(r.runStatus,'failed'); await assert.rejects(access(path.join(r.runDirectory,'manifest.json')));
});
test('late invalid visual data cannot leave a completed failure record', async () => {
  const r = await runGeometryResearch(await fixture(),{executeWorker:async(p,a)=>{
    await successfulWorker(p,a);
    const root = a[4];
    await writeFile(path.join(root,'visual-data.json'),JSON.stringify({panels:[{extent:[0,1,0,1],lines:[{method:'wrong',points:[[0,0],[1,1]]}]}]}));
    const worker = JSON.parse(await readFile(path.join(root,'worker-result.json')));
    worker.artifactHashes['visual-data.json'] = await hashFile(path.join(root,'visual-data.json'));
    await writeFile(path.join(root,'worker-result.json'),JSON.stringify(worker));
    return {exitCode:0};
  }});
  assert.equal(r.runStatus,'failed');
  assert.equal(JSON.parse(await readFile(path.join(r.runDirectory,'failure.json'))).runStatus,'failed');
  await assert.rejects(access(path.join(r.runDirectory,'manifest.json')));
  await assert.rejects(access(path.join(r.runDirectory,'summary.json')));
  await assert.rejects(access(path.join(r.runDirectory,'report.html')));
});
test('omitted mandatory changes and contradictory worker markers fail finalization', async () => {
  for (const marker of ['failure.json','manifest.json','summary.json','report.html']) {
    const r = await runGeometryResearch(await fixture(),{executeWorker:async(p,a)=>{
      await successfulWorker(p,a); await writeFile(path.join(a[4],marker),'worker-created marker'); return {exitCode:0};
    }});
    assert.equal(r.runStatus,'failed',marker); await assert.rejects(access(path.join(r.runDirectory,'manifest.json')));
  }
  const r = await runGeometryResearch(await fixture(),{executeWorker:(p,a)=>successfulWorker(p,a,({files,worker})=>{
    files.comparisons[0].artifacts=[]; worker.sources[0].features[0].comparison.artifacts=[];
  })});
  assert.equal(r.runStatus,'failed');
});
test('different attribute groups require exactly both overlap methods and full new-overlap evidence',async()=>{
  const complete=await runGeometryResearch(await fixture(),{executeWorker:(p,a)=>successfulWorker(p,a,undefined,2)});
  assert.equal(complete.runStatus,'completed',complete.error);
  for(const mutate of [({worker})=>delete worker.sources[0].overlaps,({worker})=>worker.sources[0].overlaps.pop(),
    ({worker})=>worker.sources[0].overlaps.push(worker.sources[0].overlaps[0]),
    ({worker})=>worker.sources[0].overlaps[0].newOverlapArtifact='missing.geojson',
    ({worker})=>worker.sources[0].features[0].comparison.probes=[]]) {
    const r=await runGeometryResearch(await fixture(),{executeWorker:(p,a)=>successfulWorker(p,a,mutate,2)});
    assert.equal(r.runStatus,'failed',r.error);
  }
});

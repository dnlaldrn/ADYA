import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, realpath, lstat, rename, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual } from 'node:util';
import { containedFile } from './files.mjs';
import { validateResearchInputs, validateResearchResult, safeRelative, METHODS } from './geometry-research-contract.mjs';
import { renderResearchReport } from './geometry-research-report.mjs';

const identity = row => JSON.stringify([row.sourceId,row.layer,row.featureId]);
async function eachRow(file, consume) {
  const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  try { for await (const line of lines) { if (!line) throw new Error('Empty evidence row'); consume(JSON.parse(line)); } }
  finally { lines.close(); }
}
function requireEvidence(condition, message) { if (!condition) throw new Error(message); }
function verifyComparison(f, hashes) {
  const c=f.comparison, prefix=`changes/${f.sourceId}-${f.featureId}`;
  const required=['linework-polygon-view','structure-polygon-view','linework-missing','linework-added','linework-collapsed','structure-missing','structure-added','structure-collapsed','symmetric-difference'].map(name=>`${prefix}-${name}.geojson`);
  if(f.original.valid) required.push(`${prefix}-valid-original-polygon-view.geojson`);
  requireEvidence(isDeepStrictEqual(c.units,{length:'degrees',area:'square degrees'}) && typeof c.topologicallyEqual==='boolean' && typeof c.unresolved==='boolean' && Number.isFinite(c.symmetricDifferenceArea) && c.symmetricDifferenceArea>=0,'Incomplete comparison metrics');
  requireEvidence(Array.isArray(c.artifacts) && required.every(file=>c.artifacts.includes(file) && file in hashes) && new Set(c.artifacts).size===c.artifacts.length && c.differenceFile===`${prefix}-symmetric-difference.geojson`,'Missing mandatory change artifacts');
  requireEvidence(Array.isArray(c.collapsed) && isDeepStrictEqual(c.collapsed,Object.keys(METHODS).filter(m=>f.candidates[m].lowerDimensions>0)),'Collapse accounting mismatch');
  requireEvidence(Array.isArray(c.probes) && (c.probes.length>0 || typeof c.probeNotice==='string' && c.probeNotice.length>0),'Missing point comparison evidence');
  for(const probe of c.probes) requireEvidence(Array.isArray(probe.coordinate) && probe.coordinate.length===2 && probe.coordinate.every(Number.isFinite) && typeof probe.construction==='string' && Object.keys(METHODS).every(m=>typeof probe.intersects?.[m]==='boolean'),'Incomplete probe observation');
  let changed=!c.topologicallyEqual || c.collapsed.length>0;
  for(const m of Object.keys(METHODS)) {
    const line=c.linework?.[m];
    requireEvidence(c.polygons?.[m]===`${prefix}-${m}-polygon-view.geojson` && line && ['missingEmpty','addedEmpty'].every(k=>typeof line[k]==='boolean') && ['missingLength','addedLength'].every(k=>Number.isFinite(line[k]) && line[k]>=0),'Incomplete linework comparison');
    changed ||= !line.missingEmpty || !line.addedEmpty || !f.candidates[m].valid || f.candidates[m].empty;
  }
  if(f.original.valid) {
    requireEvidence(c.originalPolygonFile===`${prefix}-valid-original-polygon-view.geojson` && Object.keys(METHODS).every(m=>typeof c.originalEquality?.[m]==='boolean'),'Missing valid-original baseline');
    changed ||= Object.values(c.originalEquality).some(v=>!v);
  } else requireEvidence(c.originalEquality===null && c.originalPolygonFile===null,'Invalid-original interior baseline forbidden');
  requireEvidence(!changed || c.unresolved,'Unresolved geometry finding suppressed');
}
export async function verifyWorker(root, inputs) {
  const worker = JSON.parse(await readFile(path.join(root,'worker-result.json'),'utf8'));
  requireEvidence(Object.keys(worker).every(k => ['toolVersions','settings','sources','comparisonFailures','artifactHashes'].includes(k)), 'Unexpected worker properties / approval claims');
  requireEvidence(isDeepStrictEqual(worker.settings,METHODS), 'Method settings mismatch');
  const meetsVersion = (value,major,minor) => {
    if (!/^\d+\.\d+\.\d+$/.test(value ?? '')) return false;
    const [a,b] = value.split('.').map(Number); return a > major || a === major && b >= minor;
  };
  requireEvidence(worker.toolVersions?.methodsVerified === true && meetsVersion(worker.toolVersions.GDAL,3,9) && meetsVersion(worker.toolVersions.GEOS,3,10), 'Runtime verification absent');
  requireEvidence(Array.isArray(worker.comparisonFailures) && worker.comparisonFailures.length === 0, 'Required comparison failed');
  requireEvidence(Array.isArray(worker.sources) && worker.sources.length === inputs.sources.length, 'Incomplete source accounting');
  const expected = new Map(inputs.sources.map(s => [s.sourceId,s])), features = new Map(), counts = new Map();
  for (const source of worker.sources) {
    requireEvidence(expected.has(source.sourceId) && !counts.has(source.sourceId) && Number.isSafeInteger(source.featureCount) && source.featureCount > 0 && source.features.length === source.featureCount, 'Source accounting mismatch');
    const layer = path.posix.basename(expected.get(source.sourceId).layerMember,'.shp');
    counts.set(source.sourceId,{source,attributes:0,originals:0,candidates:0,pieces:0,comparisons:0});
    for (const f of source.features) {
      const key = identity(f);
      requireEvidence(f.sourceId === source.sourceId && f.layer === layer && /^\d+$/.test(f.featureId) && !features.has(key) && f.attributeRef === key && f.comparison?.status === 'completed' && f.comparison.failures?.length === 0, 'Feature lineage / comparison mismatch');
      features.set(key,{ finding:f, originals:0, attributes:0, candidates:new Set(), pieces:{linework:0,structure:0}, comparisons:0, attributeData:null });
    }
  }
  const required = ['attributes.jsonl','originals.jsonl','candidates.jsonl','pieces.jsonl','comparisons.jsonl','visual-data.json'];
  requireEvidence(worker.artifactHashes && required.every(f => f in worker.artifactHashes), 'Missing worker artifacts');
  for (const [file,hash] of Object.entries(worker.artifactHashes)) {
    safeRelative(file);
    const artifact = await containedFile(root,file);
    requireEvidence(await hashFile(artifact) === hash,'Artifact checksum mismatch');
  }
  for(const {finding} of features.values()) verifyComparison(finding,worker.artifactHashes);
  for (const kind of ['attributes','originals','candidates','pieces','comparisons']) {
    await eachRow(path.join(root,`${kind}.jsonl`), row => {
      const key = identity(row), f = features.get(key);
      requireEvidence(f, 'Unknown evidence lineage');
      counts.get(row.sourceId)[kind]++;
      if (kind === 'comparisons') {
        requireEvidence(++f.comparisons === 1 && isDeepStrictEqual(row,f.finding.comparison),'Comparison evidence mismatch');
        for (const artifact of row.artifacts) requireEvidence(artifact in worker.artifactHashes,'Missing change artifact');
      } else {
        requireEvidence(row.attributeRef === key,'Attribute lineage mismatch');
        if (kind === 'attributes') {
          requireEvidence(++f.attributes === 1 && Array.isArray(row.fields) && row.fields.length === row.values?.length,'Authoritative attributes mismatch');
          row.values.forEach((v,i) => requireEvidence(v.type === row.fields[i].type && ['value','unset','null'].includes(v.state) && (v.state === 'value' || v.value === null) && (![0,2,12].includes(v.type) || v.state !== 'value' || typeof v.value === 'string'),'Attribute type/value mismatch'));
          f.attributeData={fields:row.fields,values:row.values};
        } else {
          requireEvidence(row.geometry?.type && ('coordinates' in row.geometry || 'geometries' in row.geometry),'Missing full geometry');
          if (kind === 'originals') requireEvidence(++f.originals === 1,'Duplicate original');
          else {
            requireEvidence(row.method in METHODS,'Unknown candidate method');
            if (kind === 'candidates') { requireEvidence(!f.candidates.has(row.method),'Duplicate candidate'); f.candidates.add(row.method); }
            else requireEvidence(row.pieceIndex === f.pieces[row.method]++,'Piece accounting mismatch');
          }
        }
      }
    });
  }
  for (const f of features.values()) {
    requireEvidence(f.attributes === 1 && f.originals === 1 && f.comparisons === 1 && f.candidates.size === 2, 'Incomplete feature evidence');
    for (const method of Object.keys(METHODS)) requireEvidence(f.pieces[method] === f.finding.candidates[method]?.pieces,'Missing candidate pieces');
  }
  for (const {source,attributes,originals,candidates,pieces,comparisons} of counts.values()) {
    requireEvidence(attributes === source.featureCount && originals === source.featureCount && comparisons === source.featureCount && candidates === source.candidateCount && candidates === source.featureCount*2 && pieces === source.pieceCount,'Source totals mismatch');
    requireEvidence(Array.isArray(source.overlaps),'Missing source overlap accounting');
    const expectedPairs=new Map();
    for(let i=0;i<source.features.length;i++) for(let j=i+1;j<source.features.length;j++) {
      const a=features.get(identity(source.features[i])),b=features.get(identity(source.features[j]));
      if(isDeepStrictEqual(a.attributeData,b.attributeData)) continue;
      for(const method of Object.keys(METHODS)) expectedPairs.set(JSON.stringify([a.finding.featureId,b.finding.featureId,method]),{a,b});
    }
    requireEvidence(source.overlaps.length===expectedPairs.size,'Incomplete distinct-attribute overlap set');
    for(const overlap of source.overlaps) {
      const pair=expectedPairs.get(JSON.stringify([...(overlap.featureIds ?? []),overlap.method]));
      requireEvidence(pair && overlap.sourceId===source.sourceId && overlap.status==='completed' && overlap.artifact in worker.artifactHashes && typeof overlap.empty==='boolean' && Number.isFinite(overlap.area) && overlap.area>=0 && overlap.units==='square degrees' && isDeepStrictEqual(overlap.groups,[pair.a.attributeData,pair.b.attributeData]),'Incomplete source overlap comparison');
      if(pair.a.finding.original.valid && pair.b.finding.original.valid) requireEvidence(Number.isFinite(overlap.newOverlapArea) && overlap.newOverlapArea>=0 && overlap.newOverlapArtifact in worker.artifactHashes,'Missing new-overlap evidence');
      else requireEvidence(overlap.newOverlapArea===null && overlap.newOverlapArtifact===null,'Invalid-original overlap truth forbidden');
      expectedPairs.delete(JSON.stringify([...overlap.featureIds,overlap.method]));
    }
    requireEvidence(expectedPairs.size===0,'Duplicate / omitted overlap method');
  }
  return worker;
}

export async function hashFile(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
const inside = (parent, child) => child === parent || child.startsWith(parent + path.sep);
async function resolvedDestination(file) {
  try { return await realpath(file); }
  catch (e) { if (e.code !== 'ENOENT') throw e; return path.join(await resolvedDestination(path.dirname(file)), path.basename(file)); }
}
export function executeWorker(python, args) {
  return new Promise(resolve => execFile(python, args, { maxBuffer: 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => resolve({ exitCode: error ? error.code || 1 : 0, stdout, stderr: stderr || error?.message || '' })));
}
export async function runGeometryResearch({ inputsPath, sourceRoot, outputRoot, python }, options = {}) {
  const inputs = validateResearchInputs(JSON.parse(await readFile(inputsPath, 'utf8')));
  const sourceBase = await realpath(sourceRoot), outputBase = await resolvedDestination(path.resolve(outputRoot));
  if (inside(sourceBase, outputBase) || inside(outputBase, sourceBase)) throw new Error('Source/output overlap');
  const originals = [];
  for (const source of inputs.sources) {
    const file = await containedFile(sourceBase, source.archive);
    if (await hashFile(file) !== source.sha256) throw new Error('Source checksum mismatch');
    originals.push({ file, source });
  }
  await mkdir(outputBase, { recursive: true });
  if (await realpath(outputBase) !== outputBase) throw new Error('Output root changed');
  const runDirectory = await mkdtemp(path.join(outputBase, 'run-'));
  const result = { schemaVersion: 1, purpose: 'geometry-research', approvalStatus: 'not-approved', releaseEligible: false,
    runStatus: 'failed', findingsStatus: 'unresolved', inputHashes: Object.fromEntries(inputs.sources.map(s => [s.sourceId, s.sha256])),
    toolVersions: {}, settings: METHODS, features: [], artifactHashes: {}, runDirectory, createdAt: new Date().toISOString() };
  try {
    const staged = structuredClone(inputs); await mkdir(path.join(runDirectory, 'inputs'));
    for (let i = 0; i < originals.length; i++) {
      const { file, source } = originals[i]; staged.sources[i].archive = `inputs/${source.sourceId}.zip`;
      const dest = path.join(runDirectory, staged.sources[i].archive);
      await pipeline(createReadStream(file), createWriteStream(dest, { flags: 'wx' }));
      if (await hashFile(dest) !== source.sha256 || await hashFile(file) !== source.sha256) throw new Error('Staging checksum mismatch');
    }
    const stagedPath = path.join(runDirectory, 'staged-inputs.json');
    await writeFile(stagedPath, JSON.stringify(staged), { flag: 'wx' });
    const configHash = await hashFile(stagedPath);
    const worker = options.executeWorker ?? executeWorker;
    let execution;
    try { execution = await worker(python, [fileURLToPath(new URL('./geometry-research-worker.py', import.meta.url)), '--inputs', stagedPath, '--output', runDirectory]); }
    catch (error) { execution = {exitCode:1,stderr:error.message}; }
    await writeFile(path.join(runDirectory, 'worker.log'), String(execution.stderr ?? '').slice(0, 1024 * 1024));
    for (let i = 0; i < originals.length; i++) if (await hashFile(originals[i].file) !== originals[i].source.sha256 || await hashFile(path.join(runDirectory, staged.sources[i].archive)) !== originals[i].source.sha256) throw new Error('Input mutation after worker');
    if (await hashFile(stagedPath) !== configHash) throw new Error('Staged configuration mutation');
    const markers=[];
    for(const file of ['failure.json','summary.json','report.html','manifest.json','manifest.pending']) {
      try {await lstat(path.join(runDirectory,file)); markers.push(file);}
      catch(error) {if(error.code!=='ENOENT')throw error;}
    }
    for(const file of markers) await rename(path.join(runDirectory,file),path.join(runDirectory,`worker-unexpected-${file}`));
    if(markers.length) throw new Error('Worker-created finalization markers rejected');
    if (execution.exitCode !== 0) throw new Error(`Worker failed: ${execution.exitCode}`);
    const evidence = await verifyWorker(runDirectory, inputs);
    result.toolVersions = evidence.toolVersions;
    result.features = evidence.sources.flatMap(s => s.features);
    result.overlaps = evidence.sources.flatMap(s => s.overlaps ?? []);
    result.sourceAccounting = evidence.sources.map(({sourceId,featureCount,candidateCount,pieceCount}) => ({sourceId,featureCount,candidateCount,pieceCount}));
    result.artifactHashes = {...evidence.artifactHashes};
    result.artifactHashes['worker-result.json'] = await hashFile(path.join(runDirectory,'worker-result.json'));
    result.artifactHashes['staged-inputs.json'] = configHash;
    for (const s of staged.sources) result.artifactHashes[s.archive] = s.sha256;
    result.toolHashes = {};
    for (const name of ['geometry-research.mjs','geometry-research-contract.mjs','geometry-research-report.mjs','geometry-research-worker.py','geometry_candidates.py','geometry_comparison.py']) result.toolHashes[name] = await hashFile(fileURLToPath(new URL(name,import.meta.url)));
    result.runStatus = 'completed';
    const unresolved = result.features.some(f => f.comparison.unresolved || Object.values(f.candidates).some(c => !c.valid || c.empty || c.lowerDimensions > 0)) || result.overlaps.some(o => !o.empty);
    result.findingsStatus = unresolved ? 'unresolved' : 'comparison-only';
    validateResearchResult(result);
    const summary = {...result}; delete summary.runDirectory; delete summary.createdAt;
    // Run metadata lives only in the manifest; summary/report are reproducible content.
    const visual = JSON.parse(await readFile(path.join(runDirectory,'visual-data.json'),'utf8'));
    const report=renderResearchReport(summary,visual);
    await writeFile(path.join(runDirectory,'summary.json'),JSON.stringify(summary,null,2),{flag:'wx'});
    await writeFile(path.join(runDirectory,'report.html'),report,{flag:'wx'});
    for (const file of ['summary.json','report.html']) result.artifactHashes[file] = await hashFile(path.join(runDirectory,file));
    await writeFile(path.join(runDirectory,'manifest.pending'),JSON.stringify(result,null,2),{flag:'wx'});
    await rename(path.join(runDirectory,'manifest.pending'),path.join(runDirectory,'manifest.json'));
    return result;
  } catch (error) {
    result.runStatus = 'failed'; result.findingsStatus = 'unresolved';
    for(const file of ['summary.json','report.html','manifest.pending']) await rm(path.join(runDirectory,file),{force:true});
    result.error = error.message; validateResearchResult(result);
    await writeFile(path.join(runDirectory, 'failure.json'), JSON.stringify(result, null, 2), { flag: 'wx' });
    return result;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const names = {'inputs':'inputsPath','source-root':'sourceRoot','output-root':'outputRoot','python':'python'}, args = {};
    for (let i=2;i<process.argv.length;i+=2) {
      const key = names[process.argv[i]?.replace(/^--/,'')];
      if (!process.argv[i].startsWith('--') || !key || key in args || !process.argv[i+1]) throw new Error('Expected --inputs --source-root --output-root --python with values');
      args[key]=process.argv[i+1];
    }
    if (Object.keys(args).length !== 4) throw new Error('All four research arguments are required');
    const result = await runGeometryResearch(args);
    console.log(JSON.stringify({runStatus:result.runStatus,findingsStatus:result.findingsStatus,runDirectory:result.runDirectory,error:result.error}));
    if (result.runStatus !== 'completed') process.exitCode=1;
  } catch (error) { console.error(error.message); process.exitCode=1; }
}

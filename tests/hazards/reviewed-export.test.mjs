import test from 'node:test';
import assert from 'node:assert/strict';
import { syntheticSource } from '../helpers/hazard-fixtures.mjs';
import { validateSourceRecord } from '../../shared/hazard-contract.mjs';
import { syntheticDerivedRecords } from '../helpers/geometry-acceptance-fixtures.mjs';
import { writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { verifyDerivedSource } from '../../tools/hazards/reviewed-export.mjs';
import { stageVector, iterateStagedVector } from '../../tools/hazards/vector-reader.mjs';

const ref=file=>({file,sha256:'a'.repeat(64)});
export function processing() {return {schemaVersion:1,research:ref('research/manifest.json'),review:ref('review.json'),export:ref('export-manifest.json'),lineage:ref('flood-lineage.jsonl'),sourceId:'flood',layerMember:'shape.shp',archiveSha256:'a'.repeat(64),members:['shp','shx','dbf','prj'].map(ext=>({path:`shape.${ext}`,bytes:1,sha256:'a'.repeat(64)})),method:'linework',exportSha256:'a'.repeat(64)};}
test('legacy records stay valid; derived exports require strict provenance matching file hash',()=>{
  assert.equal(validateSourceRecord(syntheticSource()).kind,'hazard');
  assert.throws(()=>validateSourceRecord(syntheticSource({sourceFile:'flood.geojsonl'})),/provenance/i);
  const record=syntheticSource({sourceFile:'flood.geojsonl',geometryProcessing:processing()});assert.equal(validateSourceRecord(record),record);
  for(const change of [p=>p.approved=true,p=>p.method='automatic',p=>p.exportSha256='b'.repeat(64),p=>p.members.pop(),p=>p.lineage.file='../escape']) {const value=structuredClone(record);change(value.geometryProcessing);assert.throws(()=>validateSourceRecord(value));}
});
test('derived staging preserves exact bytes and never invokes GDAL conversion',async()=>{
  const f=await syntheticDerivedRecords(),record=f.records[0];const staged=await stageVector({file:record.sourceFile,sha256:record.sha256,crs:record.crs},{sourceRoot:f.evidenceRoot,directory:path.join(f.root,'staging'),record,runTool:()=>{throw Error('Derived export must not invoke GDAL');}});
  assert.equal(staged.featureCount,2);assert.equal(await readFile(staged.file,'utf8'),await readFile(path.join(f.evidenceRoot,record.sourceFile),'utf8'));
  let count=0;for await(const feature of iterateStagedVector(staged)){assert.equal(feature.id,String(count++));}assert.equal(count,2);
  await writeFile(staged.file,'mutated');await assert.rejects(async()=>{for await(const feature of iterateStagedVector(staged)){void feature;}},/checksum/i);
});
test('derived review, source, sidecar and original packet mutations fail before staging',async()=>{
  for(const select of [r=>r.sourceFile,r=>r.geometryProcessing.review.file,r=>r.geometryProcessing.lineage.file,r=>r.geometryProcessing.research.file]){
    const f=await syntheticDerivedRecords(),record=f.records[0];await writeFile(path.join(f.evidenceRoot,select(record)),'changed');await assert.rejects(verifyDerivedSource(record,f.evidenceRoot),/checksum/i);
  }
});
test('rehashing a dishonest binary lineage identity does not make it valid',async()=>{
  const {hashFile}=await import('../../tools/hazards/geometry-research.mjs');const f=await syntheticDerivedRecords(),r=f.records[0];await verifyDerivedSource(r,f.evidenceRoot);
  const sidecarFile=path.join(f.evidenceRoot,r.geometryProcessing.lineage.file),rows=(await readFile(sidecarFile,'utf8')).trim().split('\n').map(JSON.parse);rows[0].geometryIsoWkbSha256='c'.repeat(64);await writeFile(sidecarFile,rows.map(JSON.stringify).join('\n')+'\n');r.geometryProcessing.lineage.sha256=await hashFile(sidecarFile);
  const exportFile=path.join(f.evidenceRoot,r.geometryProcessing.export.file),manifest=JSON.parse(await readFile(exportFile,'utf8'));manifest.artifactHashes[path.basename(sidecarFile)]=r.geometryProcessing.lineage.sha256;await writeFile(exportFile,JSON.stringify(manifest));r.geometryProcessing.export.sha256=await hashFile(exportFile);
  await assert.rejects(verifyDerivedSource(r,f.evidenceRoot),/binary|wkb/i);
});

import { polygonWkbSha256 } from '../../tools/hazards/geometry-wkb.mjs';
import { sha256 } from '../../tools/hazards/files.mjs';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { crc32 } from 'node:zlib';
import { hashFile, runGeometryResearch } from '../../tools/hazards/geometry-research.mjs';

function storedZip(members) {
  const local=[],central=[];let offset=0;
  for(const {path:name} of members) {
    const bytes=Buffer.from('x'),label=Buffer.from(name),crc=crc32(bytes),header=Buffer.alloc(30),entry=Buffer.alloc(46);
    header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt32LE(crc,14);header.writeUInt32LE(1,18);header.writeUInt32LE(1,22);header.writeUInt16LE(label.length,26);
    entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(20,4);entry.writeUInt16LE(20,6);entry.writeUInt32LE(crc,16);entry.writeUInt32LE(1,20);entry.writeUInt32LE(1,24);entry.writeUInt16LE(label.length,28);entry.writeUInt32LE(offset,42);
    local.push(header,label,bytes);central.push(entry,label);offset+=header.length+label.length+bytes.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(members.length,8);end.writeUInt16LE(members.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,directory,end]);
}
export async function syntheticPacket() {
  const root=await mkdtemp(path.join(os.tmpdir(),'acceptance-packet-')),sourceRoot=path.join(root,'sources');await mkdir(sourceRoot);
  const sources=['flood','landslide','surge'].map(hazardId=>({sourceId:hazardId,hazardId,archive:`inputs/${hazardId}.zip`,sha256:'',layerMember:'shape.shp',expectedCrs:'EPSG:4326',members:['shp','shx','dbf','prj'].map(ext=>({path:`shape.${ext}`,bytes:1,sha256:sha256('x')}))}));
  for(const s of sources){const file=path.join(sourceRoot,s.archive);await mkdir(path.dirname(file),{recursive:true});const bytes=storedZip(s.members);s.sha256=sha256(bytes);await writeFile(file,bytes);}
  const inputsPath=path.join(root,'inputs.json');await writeFile(inputsPath,JSON.stringify({schemaVersion:1,purpose:'geometry-research',sources}));
  const result=await runGeometryResearch({inputsPath,sourceRoot,outputRoot:path.join(root,'runs'),python:'synthetic'},{executeWorker:(p,a)=>syntheticPacketWorker(p,a,undefined,2)});
  if(result.runStatus!=='completed')throw Error(result.error);
  return {packetRoot:result.runDirectory,sourceRoot,root};
}
export async function syntheticDerivedRecords() {
  const {verifyResearchPacket}=await import('../../tools/hazards/geometry-acceptance-packet.mjs');
  const {syntheticSource}=await import('./hazard-fixtures.mjs');
  const f=await syntheticPacket(),inventory=await verifyResearchPacket(f),root=f.root,exportRoot=path.join(root,'export');await mkdir(exportRoot);
  const relative=file=>path.relative(root,file).split(path.sep).join('/');
  const ref=async file=>({file:relative(file),sha256:await hashFile(file)});
  const review=acceptanceReview(inventory,true),reviewFile=path.join(root,'review.json');await writeFile(reviewFile,JSON.stringify(review));await writeFile(path.join(root,'review.txt'),'independent review');
  const research=await ref(path.join(f.packetRoot,'manifest.json')),reviewRef=await ref(reviewFile);
  const attrs=(await readFile(path.join(f.packetRoot,'attributes.jsonl'),'utf8')).trim().split('\n').map(JSON.parse),candidates=(await readFile(path.join(f.packetRoot,'candidates.jsonl'),'utf8')).trim().split('\n').map(JSON.parse),pieces=(await readFile(path.join(f.packetRoot,'pieces.jsonl'),'utf8')).trim().split('\n').map(JSON.parse);
  const artifactHashes={},sourceInventory=[];
  for(const source of inventory.sources){const features=[],lineage=[];
    candidates.forEach((candidate,index)=>{if(candidate.sourceId!==source.sourceId || candidate.method!=='linework')return;const attributeRow=attrs.findIndex(a=>a.sourceId===source.sourceId && a.featureId===candidate.featureId),attributes=attrs[attributeRow];
      features.push({type:'Feature',id:candidate.featureId,properties:{class:Number(attributes.values[0].value)},geometry:candidate.geometry,adyaGeometryProvenance:{schemaVersion:1,sourceId:source.sourceId,layer:'shape',featureId:candidate.featureId,method:'linework',researchManifestSha256:research.sha256,acceptanceReviewSha256:reviewRef.sha256}});
      lineage.push({kind:'feature',sourceId:source.sourceId,layer:'shape',featureId:candidate.featureId,method:'linework',attributes,attributeRow,attributeSha256:inventory.artifactHashes['attributes.jsonl'],candidateRow:index,candidateSha256:inventory.artifactHashes['candidates.jsonl'],geometryIsoWkbSha256:polygonWkbSha256(candidate.geometry),pieceCount:1});
      const pieceRow=pieces.findIndex(p=>p.sourceId===source.sourceId && p.featureId===candidate.featureId && p.method==='linework');lineage.push({kind:'piece',sourceId:source.sourceId,layer:'shape',featureId:candidate.featureId,method:'linework',pieceIndex:0,pieceRow,pieceSha256:inventory.artifactHashes['pieces.jsonl']});
    });
    for(const [name,rows]of [[source.sourceId+'.geojsonl',features],[source.sourceId+'-lineage.jsonl',lineage]]){const file=path.join(exportRoot,name);await writeFile(file,rows.map(JSON.stringify).join('\n')+'\n');artifactHashes[name]=await hashFile(file);}
    sourceInventory.push({sourceId:source.sourceId,featureCount:2,pieceCount:2,featureIds:['0','1'],method:'linework',source});
  }
  const manifestFile=path.join(exportRoot,'export-manifest.json');await writeFile(manifestFile,JSON.stringify({schemaVersion:1,purpose:'geometry-accepted-export',geometryAccepted:true,releaseEligible:false,research,review:reviewRef,evidenceHashes:{'review.txt':sha256('independent review')},toolVersions:inventory.toolVersions,sourceInventory,artifactHashes}));
  const records=[];
  for(const source of inventory.sources){const file=path.join(exportRoot,source.sourceId+'.geojsonl'),fileHash=await hashFile(file);records.push(syntheticSource({hazardId:source.hazardId,componentId:'derived-'+source.sourceId,datasetId:'derived-'+source.sourceId,sourceFile:relative(file),sha256:fileHash,layerFamily:source.hazardId==='flood'?'ph_fh_100yr':source.hazardId==='surge'?'ph_ssh_ssa4':'synthetic-family',classMapping:[1,2].map((value,i)=>({values:{class:value},displayClass:'Synthetic '+value,order:i,paletteKey:String(value),evidenceRefs:['synthetic-document']})),geometryProcessing:{schemaVersion:1,research,review:reviewRef,export:await ref(manifestFile),lineage:await ref(path.join(exportRoot,source.sourceId+'-lineage.jsonl')),sourceId:source.sourceId,layerMember:source.layerMember,archiveSha256:source.sha256,members:source.members,method:'linework',exportSha256:fileHash}}));}
  return {...f,records,evidenceRoot:root,exportRoot};
}

export function acceptanceInventory() {
  const sources = ['flood','landslide','surge'].map(hazardId => ({sourceId:hazardId,hazardId,sha256:sha256(hazardId),layerMember:'shape.shp'}));
  return {manifestHash:sha256('manifest'),sources,features:sources.flatMap(s=>['0','1'].map(featureId=>({sourceId:s.sourceId,featureId}))),pairs:sources.map(s=>({sourceId:s.sourceId,featureIds:['0','1'],artifacts:{linework:{file:`changes/${s.sourceId}-linework.geojson`,sha256:sha256('linework')},structure:{file:`changes/${s.sourceId}-structure.geojson`,sha256:sha256('structure')}}}))};
}
export function acceptanceReview(inventory=acceptanceInventory(),accepted=false) {
  const evidenceRefs=accepted?[{file:'review.txt',sha256:sha256('independent review')}]:[];
  const disposition=accepted?'accepted':'deferred';
  return {schemaVersion:1,purpose:'geometry-acceptance-review',research:{file:'manifest.json',sha256:inventory.manifestHash},sources:inventory.sources.map(s=>({sourceId:s.sourceId,hazardId:s.hazardId,archiveSha256:s.sha256,layerMember:s.layerMember,method:accepted?'linework':null,disposition,reviewer:accepted?'Supplied synthetic reviewer':null,reviewedAt:accepted?'2026-10-05T00:00:00Z':null,rationale:accepted?'Synthetic independent observations retained.':'Independent decisions have not been supplied.',evidenceRefs,features:inventory.features.filter(f=>f.sourceId===s.sourceId).map(f=>({featureId:f.featureId,disposition,rationale:'Inspect original diagnostics and both complete candidates.',evidenceRefs})),pairs:inventory.pairs.filter(p=>p.sourceId===s.sourceId).map(p=>({featureIds:p.featureIds,disposition,rationale:'Inspect intersection dimensions and contributing attributes.',evidenceRefs,artifacts:p.artifacts,interpretation:accepted?'preserve-ambiguity':'defer'}))}))};
}

export async function syntheticPacketWorker(_python, args, mutate, featureCount = 1) {
  const root = args[4]; const staged = JSON.parse(await readFile(args[2], 'utf8'));
  const files = Object.fromEntries(['attributes','originals','candidates','pieces','comparisons'].map(f => [f, []]));
  const sources = [];
  for (const s of staged.sources) {
    const features = [], attributeRows = [], overlaps = [];
    for (let id=0;id<featureCount;id++) {
    const lineage = {sourceId:s.sourceId, layer:'shape', featureId:String(id)};
    const ref = JSON.stringify([s.sourceId,'shape',String(id)]);
    const geometry = {type:'Polygon', coordinates: [[[121,13.614619600000095],[122,13.614619600000095],[122,14],[121,13.614619600000095]]]};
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
    const feature = {...lineage,attributeRef:ref,original:{valid:true,type:'POLYGON'},candidates:{linework:{type:'POLYGON',pieces:1,valid:true,empty:false,lowerDimensions:0},structure:{type:'POLYGON',pieces:1,valid:true,empty:false,lowerDimensions:0}},comparison};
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

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { validateSourceRecord } from '../../shared/hazard-contract.mjs';
import { verifyWorker, hashFile } from './geometry-research.mjs';
import { verifyReference, verifyAcceptanceReview, packetRows, verifyMembers } from './geometry-acceptance-packet.mjs';
import { validateResearchInputs, validateResearchResult } from './geometry-research-contract.mjs';
import { requireAcceptance as check } from './geometry-acceptance-contract.mjs';
import { polygonWkbSha256 } from './geometry-wkb.mjs';

export function decodeTypedAttributes(row) {
  check(row.fields.length===row.values.length,'Typed attribute accounting mismatch');const properties={};
  row.fields.forEach((field,index)=>{
    const typed=row.values[index];check([0,2,4,12].includes(field.type) && typed.type===field.type && !Object.hasOwn(properties,field.name),'Unsupported/duplicate typed field');
    let value=typed.value;
    if(typed.state==='unset' || typed.state==='null'){check(value===null,'Null/unset state mismatch');if(typed.state==='unset')return;}
    else {
      check(typed.state==='value' && typeof value==='string','Unsupported typed attribute');
      if([0,12].includes(field.type)){const parsed=Number(value);check(Number.isSafeInteger(parsed) && String(parsed)===value,'Unsafe integer');value=parsed;}
      else if(field.type===2){const match=/^(-?)0x([a-f0-9]+)\.([a-f0-9]+)p([+-]\d+)$/.exec(value);check(match,'Invalid hexadecimal real');value=(match[1]? -1:1)*(Number(BigInt('0x'+match[2]+match[3]))/2**(4*match[3].length))*2**Number(match[4]);check(Number.isFinite(value) && !Object.is(value,-0),'Nonfinite/signed-zero real');}
    }
    Object.defineProperty(properties,field.name,{value,enumerable:true,writable:true,configurable:true});
  });return properties;
}
const key=row=>JSON.stringify([row.sourceId,row.layer,row.featureId]);
async function load(root,ref){return JSON.parse(await readFile(await verifyReference(root,ref),'utf8'));}
export async function verifyDerivedSource(record,evidenceRoot) {
  validateSourceRecord(record);const p=record.geometryProcessing;check(p,'Derived provenance required');
  const researchFile=await verifyReference(evidenceRoot,p.research),researchRoot=path.dirname(researchFile),manifest=validateResearchResult(JSON.parse(await readFile(researchFile,'utf8')));
  check(manifest.runStatus==='completed','Incomplete derived research');
  for(const [file,sha256]of Object.entries(manifest.artifactHashes))await verifyReference(researchRoot,{file,sha256});
  const config=validateResearchInputs(await load(researchRoot,{file:'staged-inputs.json',sha256:manifest.artifactHashes['staged-inputs.json']}));
  for(const source of config.sources)await verifyMembers(await verifyReference(researchRoot,{file:source.archive,sha256:source.sha256}),source);
  const worker=await verifyWorker(researchRoot,config);
  check(isDeepStrictEqual(worker.sources.flatMap(s=>s.features),manifest.features) && isDeepStrictEqual(worker.sources.flatMap(s=>s.overlaps),manifest.overlaps),'Derived research accounting mismatch');
  const original=config.sources.find(s=>s.sourceId===p.sourceId);
  check(original && original.hazardId===record.hazardId && original.layerMember===p.layerMember && original.sha256===p.archiveSha256 && isDeepStrictEqual(original.members,p.members),'Original source identity/member mismatch');
  const pairs=[];
  for(const o of manifest.overlaps){let pair=pairs.find(v=>v.sourceId===o.sourceId && isDeepStrictEqual(v.featureIds,o.featureIds));if(!pair){pair={sourceId:o.sourceId,featureIds:o.featureIds,artifacts:{}};pairs.push(pair);}pair.artifacts[o.method]={file:o.artifact,sha256:manifest.artifactHashes[o.artifact]};}
  const inventory={manifestHash:p.research.sha256,sources:config.sources,features:manifest.features,pairs};
  const reviewPath=await verifyReference(evidenceRoot,p.review),review=await verifyAcceptanceReview({reviewPath,evidenceRoot,inventory});
  check((record.usage==='demo')===(review.usage==='demo'),'Demo acceptance cannot be relabeled as public source approval');
  check(review.blockers.length===0 && review.sources.find(s=>s.sourceId===p.sourceId)?.method===p.method,'Unaccepted/forged derived decision');
  const exported=await load(evidenceRoot,p.export),exportRoot=path.dirname(await verifyReference(evidenceRoot,p.export));
  check((record.usage==='demo')===(exported.usage==='demo'),'Demo export usage mismatch');
  check(exported.schemaVersion===1 && exported.purpose==='geometry-accepted-export' && exported.geometryAccepted===true && exported.releaseEligible===false && exported.research.sha256===p.research.sha256 && exported.review.sha256===p.review.sha256 && isDeepStrictEqual(exported.evidenceHashes,review.evidenceHashes),'Derived export/review identity mismatch');
  for(const [file,sha256]of Object.entries(exported.artifactHashes))await verifyReference(exportRoot,{file,sha256});
  const source=exported.sourceInventory.find(s=>s.sourceId===p.sourceId);
  check(source && source.method===p.method && source.source.sha256===p.archiveSha256 && source.source.layerMember===p.layerMember && isDeepStrictEqual(source.source.members,p.members) && exported.artifactHashes[`${p.sourceId}.geojsonl`]===record.sha256 && exported.artifactHashes[`${p.sourceId}-lineage.jsonl`]===p.lineage.sha256,'Derived source/export checksum mismatch');
  const dataFile=await verifyReference(evidenceRoot,{file:record.sourceFile,sha256:record.sha256}),lineageFile=await verifyReference(evidenceRoot,p.lineage);
  const attributes=new Map();let attributeRow=0;
  for await(const row of packetRows(path.join(researchRoot,'attributes.jsonl'))){if(row.sourceId===p.sourceId)attributes.set(key(row),{row,index:attributeRow});attributeRow++;}
  const data=packetRows(dataFile),lineage=packetRows(lineageFile),pieces=packetRows(path.join(researchRoot,'pieces.jsonl'));let piece=await pieces.next(),pieceRow=0,count=0,totalPieces=0,candidateRow=0;
  try {
    for await(const candidate of packetRows(path.join(researchRoot,'candidates.jsonl'))) {
      const index=candidateRow++;if(candidate.sourceId!==p.sourceId || candidate.method!==p.method)continue;
      const attr=attributes.get(key(candidate)),feature=(await data.next()).value,sidecar=(await lineage.next()).value;
      check(attr && feature && sidecar && isDeepStrictEqual(Object.keys(feature).sort(),['adyaGeometryProvenance','geometry','id','properties','type']) && feature.type==='Feature' && feature.id===candidate.featureId && isDeepStrictEqual(feature.geometry,candidate.geometry) && isDeepStrictEqual(feature.properties,decodeTypedAttributes(attr.row)),'Derived Feature FID/geometry/attribute mismatch');
      check(isDeepStrictEqual(feature.adyaGeometryProvenance,{schemaVersion:1,sourceId:p.sourceId,layer:candidate.layer,featureId:candidate.featureId,method:p.method,researchManifestSha256:p.research.sha256,acceptanceReviewSha256:p.review.sha256}),'Derived feature foreign-member provenance mismatch');
      const finding=manifest.features.find(f=>key(f)===key(candidate));
      check(finding && finding.candidates[p.method].valid && !finding.candidates[p.method].empty && !finding.candidates[p.method].lowerDimensions && finding.comparison.topologicallyEqual && finding.comparison.symmetricDifferenceArea===0 && ['linework','structure'].every(m=>finding.comparison.linework[m].addedEmpty && finding.comparison.linework[m].missingEmpty),'Ineligible derived candidate');
      check(sidecar.kind==='feature' && key(sidecar)===key(candidate) && sidecar.method===p.method && isDeepStrictEqual(sidecar.attributes,attr.row) && sidecar.attributeRow===attr.index && sidecar.attributeSha256===manifest.artifactHashes['attributes.jsonl'] && sidecar.candidateRow===index && sidecar.candidateSha256===manifest.artifactHashes['candidates.jsonl'] && sidecar.pieceCount===finding.candidates[p.method].pieces,'Derived feature lineage mismatch');
      check(sidecar.geometryIsoWkbSha256===polygonWkbSha256(candidate.geometry),'Derived binary WKB lineage mismatch');
      for(let i=0;i<sidecar.pieceCount;i++) {
        while(!piece.done && (piece.value.sourceId!==p.sourceId || piece.value.method!==p.method)){piece=await pieces.next();pieceRow++;}
        const row=(await lineage.next()).value;
        check(!piece.done && key(piece.value)===key(candidate) && piece.value.pieceIndex===i && row?.kind==='piece' && key(row)===key(candidate) && row.method===p.method && row.pieceIndex===i && row.pieceRow===pieceRow && row.pieceSha256===manifest.artifactHashes['pieces.jsonl'],'Missing/incorrect selected piece lineage');
        piece=await pieces.next();pieceRow++;totalPieces++;
      }
      count++;attributes.delete(key(candidate));
    }
    check((await data.next()).done && (await lineage.next()).done && attributes.size===0 && count===source.featureCount && totalPieces===source.pieceCount,'Duplicate/missing derived Features/lineage');
  } finally {await data.return();await lineage.return();await pieces.return();}
  for(const ref of [p.research,p.review,p.export,p.lineage,{file:record.sourceFile,sha256:record.sha256}])await verifyReference(evidenceRoot,ref);
  check(await hashFile(researchFile)===p.research.sha256,'Derived research mutation');
  const supportingFiles=[...Object.entries(manifest.artifactHashes).map(([file,sha256])=>({file:path.join(researchRoot,file),sha256})),...Object.entries(exported.artifactHashes).map(([file,sha256])=>({file:path.join(exportRoot,file),sha256})),...[p.research,p.review,p.export,p.lineage].map(ref=>({file:path.join(evidenceRoot,ref.file),sha256:ref.sha256})),...Object.entries(review.evidenceHashes).map(([file,sha256])=>({file:path.join(evidenceRoot,file),sha256}))];
  return {sourceId:p.sourceId,featureCount:count,pieceCount:totalPieces,archiveSha256:p.archiveSha256,method:p.method,researchSha256:p.research.sha256,reviewSha256:p.review.sha256,exportManifestSha256:p.export.sha256,lineageSha256:p.lineage.sha256,exportSha256:record.sha256,supportingFiles};
}

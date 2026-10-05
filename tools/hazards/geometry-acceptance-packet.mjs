import { readFile, open, realpath, readdir } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createInflateRaw } from 'node:zlib';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { containedFile } from './files.mjs';
import { hashFile, verifyWorker } from './geometry-research.mjs';
import { validateResearchInputs, validateResearchResult, safeRelative } from './geometry-research-contract.mjs';
import { validateAcceptanceReview, requireAcceptance as check } from './geometry-acceptance-contract.mjs';

export async function verifyReference(root,ref) {
  safeRelative(ref.file);const file=await containedFile(root,ref.file);
  check(await hashFile(file)===ref.sha256,'Evidence checksum mismatch');return file;
}
export async function* packetRows(file) {
  const input=createReadStream(file),lines=createInterface({input,crlfDelay:Infinity});
  try {for await(const line of lines){check(line.length>0,'Empty packet row');yield JSON.parse(line);}}
  finally {lines.close();input.destroy();}
}
function coordinates(value) {
  check(Array.isArray(value) && value.length>0,'Missing candidate coordinates');
  if(typeof value[0]==='number')check(value.length===2 && value.every(Number.isFinite) && Math.abs(value[0])<=180 && Math.abs(value[1])<=90,'Require finite 2D EPSG:4326 coordinates');
  else for(const child of value)coordinates(child);
}
function emptyGeometry(value) {
  if(value?.type==='Feature')return emptyGeometry(value.geometry);
  if(value?.type==='GeometryCollection')return Array.isArray(value.geometries) && value.geometries.every(emptyGeometry);
  return ['Point','MultiPoint','LineString','MultiLineString','Polygon','MultiPolygon'].includes(value?.type) && Array.isArray(value.coordinates) && value.coordinates.length===0;
}

export async function verifyMembers(file,source) {
  const handle=await open(file,'r');
  try {
    const size=(await handle.stat()).size,tail=Buffer.alloc(Math.min(size,65557));
    await handle.read(tail,0,tail.length,size-tail.length);
    let end=-1;for(let i=tail.length-22;i>=0;i--)if(tail.readUInt32LE(i)===0x06054b50 && i+22+tail.readUInt16LE(i+20)===tail.length){end=i;break;}
    check(end>=0,'ZIP directory missing');
    check(tail.readUInt16LE(end+4)===0 && tail.readUInt16LE(end+6)===0 && tail.readUInt16LE(end+8)===tail.readUInt16LE(end+10),'Multi-disk ZIP unsupported');
    const count=tail.readUInt16LE(end+10),length=tail.readUInt32LE(end+12),offset=tail.readUInt32LE(end+16);
    check(count===source.members.length && length<=16*1024*1024 && offset+length===size-tail.length+end,'ZIP member inventory mismatch');
    const directory=Buffer.alloc(length);await handle.read(directory,0,length,offset);let cursor=0;const seen=new Set();
    for(let i=0;i<count;i++) {
      check(cursor+46<=length && directory.readUInt32LE(cursor)===0x02014b50,'Invalid ZIP central record');
      const flags=directory.readUInt16LE(cursor+8),method=directory.readUInt16LE(cursor+10),compressed=directory.readUInt32LE(cursor+20),bytes=directory.readUInt32LE(cursor+24),n=directory.readUInt16LE(cursor+28),extra=directory.readUInt16LE(cursor+30),comment=directory.readUInt16LE(cursor+32),attrs=directory.readUInt32LE(cursor+38),start=directory.readUInt32LE(cursor+42);
      const name=directory.subarray(cursor+46,cursor+46+n).toString('utf8');safeRelative(name);
      const item=source.members.find(m=>m.path===name),key=name.toLowerCase();
      check(item && !seen.has(key) && bytes===item.bytes && !(flags&1) && [0,8].includes(method) && ((attrs>>>16)&0xf000)!==0xa000,'Unsupported/mismatched ZIP member');seen.add(key);
      const local=Buffer.alloc(30);await handle.read(local,0,30,start);
      check(local.readUInt32LE(0)===0x04034b50 && local.readUInt16LE(6)===flags && local.readUInt16LE(8)===method,'ZIP local header mismatch');
      const localName=Buffer.alloc(local.readUInt16LE(26));await handle.read(localName,0,localName.length,start+30);
      check(localName.toString('utf8')===name,'ZIP local member mismatch');
      const data=start+30+localName.length+local.readUInt16LE(28);check(data+compressed<=offset,'ZIP member range mismatch');
      const hash=createHash('sha256');let observed=0;
      if(compressed>0) {
        const input=createReadStream(file,{start:data,end:data+compressed-1}),stream=method===8?input.pipe(createInflateRaw()):input;
        input.on('error',error=>stream.destroy(error));
        for await(const chunk of stream){observed+=chunk.length;check(observed<=bytes,'ZIP expanded size mismatch');hash.update(chunk);}
      }
      check(observed===bytes && hash.digest('hex')===item.sha256,'Member checksum mismatch');cursor+=46+n+extra+comment;
    }
    check(cursor===length,'ZIP directory trailing bytes');
  } finally {await handle.close();}
}

export async function verifyResearchPacket({packetRoot,sourceRoot}) {
  const root=await realpath(packetRoot),sourceBase=await realpath(sourceRoot);
  const folded=p=>process.platform==='win32'?p.toLowerCase():p;
  check(![ [root,sourceBase],[sourceBase,root] ].some(([a,b])=>folded(a)===folded(b) || folded(b).startsWith(folded(a)+path.sep)),'Source/packet overlap');
  const manifestFile=await containedFile(root,'manifest.json'),manifestHash=await hashFile(manifestFile);
  const manifest=validateResearchResult(JSON.parse(await readFile(manifestFile,'utf8')));
  check(manifest.runStatus==='completed','Incomplete research packet');
  const config=validateResearchInputs(JSON.parse(await readFile(await verifyReference(root,{file:'staged-inputs.json',sha256:manifest.artifactHashes['staged-inputs.json']}),'utf8')));
  for(const [file,sha256]of Object.entries(manifest.artifactHashes))await verifyReference(root,{file,sha256});
  check(isDeepStrictEqual(manifest.inputHashes,Object.fromEntries(config.sources.map(s=>[s.sourceId,s.sha256]))),'Archive identity mismatch');
  const sourceInventory=[];
  let available;
  for(const s of config.sources) {
    let archive=s.archive,file;
    try {file=await verifyReference(sourceBase,{file:archive,sha256:s.sha256});}
    catch(error) {
      if(error.code!=='ENOENT')throw error;
      available??=await Promise.all((await readdir(sourceBase,{withFileTypes:true})).filter(e=>e.isFile() && e.name.endsWith('.zip')).map(async e=>({archive:e.name,sha256:await hashFile(await containedFile(sourceBase,e.name))})));
      const matches=available.filter(e=>e.sha256===s.sha256);check(matches.length===1,'Original archive unavailable or ambiguous');archive=matches[0].archive;
      file=await verifyReference(sourceBase,{file:archive,sha256:s.sha256});
    }
    await verifyMembers(file,s);sourceInventory.push({...s,archive});
    check(manifest.artifactHashes[s.archive]===s.sha256,'Staged archive mismatch');
  }
  const worker=await verifyWorker(root,config);
  check(isDeepStrictEqual(manifest.features,worker.sources.flatMap(s=>s.features)) && isDeepStrictEqual(manifest.overlaps,worker.sources.flatMap(s=>s.overlaps)) && isDeepStrictEqual(manifest.sourceAccounting,worker.sources.map(({sourceId,featureCount,candidateCount,pieceCount})=>({sourceId,featureCount,candidateCount,pieceCount}))) && isDeepStrictEqual(manifest.toolVersions,worker.toolVersions),'Manifest/worker accounting mismatch');
  for(const [file,hash] of Object.entries(worker.artifactHashes))check(manifest.artifactHashes[file]===hash,'Worker/manifest checksum mismatch');
  for(const f of manifest.features) {
    const c=f.comparison;
    check(c.topologicallyEqual && c.symmetricDifferenceArea===0 && c.collapsed.length===0 && (f.original.valid || c.originalEquality===null),'Ineligible candidate/original baseline');
    for(const m of ['linework','structure'])check(f.candidates[m].valid && !f.candidates[m].empty && f.candidates[m].lowerDimensions===0 && ['POLYGON','MULTIPOLYGON'].includes(f.candidates[m].type) && c.linework[m].missingEmpty && c.linework[m].addedEmpty,'Ineligible geometry candidate');
    for(const file of c.artifacts.filter(file=>/(?:-missing|-added|-collapsed|-symmetric-difference)\.geojson$/.test(file))) {
      check(emptyGeometry(JSON.parse(await readFile(await containedFile(root,file),'utf8'))),'Nonempty difference/boundary/collapse artifact');
    }
  }
  for await(const row of packetRows(await containedFile(root,'candidates.jsonl'))) {
    check(['Polygon','MultiPolygon'].includes(row.geometry.type),'Unsupported candidate geometry');coordinates(row.geometry.coordinates);
  }
  check(await hashFile(manifestFile)===manifestHash,'Research manifest mutation');
  const pairs=[];
  for(const s of worker.sources)for(const o of s.overlaps) {
    let pair=pairs.find(p=>p.sourceId===s.sourceId && isDeepStrictEqual(p.featureIds,o.featureIds));
    if(!pair){pair={sourceId:s.sourceId,featureIds:o.featureIds,artifacts:{}};pairs.push(pair);}
    pair.artifacts[o.method]={file:o.artifact,sha256:manifest.artifactHashes[o.artifact]};
  }
  return {manifestHash,sources:sourceInventory,features:manifest.features,pairs,artifactHashes:manifest.artifactHashes,toolVersions:manifest.toolVersions};
}

export async function verifyAcceptanceReview({reviewPath,evidenceRoot,inventory}) {
  const reviewHash=await hashFile(reviewPath),review=validateAcceptanceReview(JSON.parse(await readFile(reviewPath,'utf8')),inventory);
  const evidenceHashes={};
  for(const s of review.sources)for(const d of [s,...s.features,...s.pairs])for(const ref of d.evidenceRefs) {
    await verifyReference(evidenceRoot,ref);
    check(!(ref.file in evidenceHashes) || evidenceHashes[ref.file]===ref.sha256,'Conflicting evidence identity');evidenceHashes[ref.file]=ref.sha256;
  }
  check(await hashFile(reviewPath)===reviewHash,'Acceptance review mutation');
  return {reviewHash,sources:review.sources,blockers:review.sources.filter(s=>s.disposition!=='accepted').map(s=>`${s.sourceId}: ${s.disposition}`),evidenceHashes,...(review.usage?{usage:review.usage}:{})};
}

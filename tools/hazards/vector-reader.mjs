import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { containedFile } from './files.mjs';
import { hashFile } from './geometry-research.mjs';
import { verifyDerivedSource } from './reviewed-export.mjs';
import { verifyAutomatedSource } from './automated-export.mjs';
import { assertReviewedCrs } from './crs.mjs';

export function checkVectorGeometry(geometry,strict=false) {
  if(!['Polygon','MultiPolygon'].includes(geometry?.type) || !geometry.coordinates?.length)throw Error('Source requires supported nonempty polygon geometry');
  function coordinates(items){if(!Array.isArray(items)||!items.length)throw Error('Invalid coordinate structure');if(typeof items[0]==='number'){if(items.length<(strict?2:2)||strict&&items.length!==2||!items.every(Number.isFinite)||Math.abs(items[0])>180||Math.abs(items[1])>90||strict&&items.some(v=>Object.is(v,-0)))throw Error('Invalid finite 2D EPSG:4326 coordinate');}else for(const item of items)coordinates(item);}
  coordinates(geometry.coordinates);
}
export async function stageVector(reference,{sourceRoot,directory,record,runTool,derivedInventory:verifiedInventory}) {
  const extension=path.extname(reference.file).toLowerCase(),derived=extension==='.geojsonl';
  if(!['.geojson','.json','.fgb','.geojsonl'].includes(extension))throw Error('Only self-contained single-file formats supported; raw multifile/archive import prohibited');
  if(derived && (!record?.geometryProcessing || reference.file!==record.sourceFile))throw Error('Derived geometry provenance required');
  const derivedInventory=derived?(verifiedInventory??await (record.geometryProcessing.schemaVersion===2?verifyAutomatedSource:verifyDerivedSource)(record,sourceRoot)):null;
  if(derivedInventory && (derivedInventory.exportSha256!==reference.sha256 || derivedInventory.sourceId!==record.geometryProcessing.sourceId))throw Error('Staged derived inventory mismatch');
  const source=await containedFile(sourceRoot,reference.file);if(await hashFile(source)!==reference.sha256)throw Error('Source checksum mismatch');
  await mkdir(directory,{recursive:true});const staged=await mkdtemp(path.join(directory,'vector-')),input=path.join(staged,'source'+extension),file=derived?input:path.join(staged,'features.geojsonl');
  await pipeline(createReadStream(source),createWriteStream(input,{flags:'wx'}));
  if(await hashFile(input)!==reference.sha256 || await hashFile(source)!==reference.sha256)throw Error('Staged source checksum mutation');
  if(derived){if(reference.crs!=='EPSG:4326')throw Error('Derived CRS must be EPSG:4326');}
  else {await assertReviewedCrs(input,reference.crs,runTool);await runTool('ogr2ogr',['-f','GeoJSONSeq','-t_srs','EPSG:4326',...(record?.usage==='demo'?['-lco','COORDINATE_PRECISION=17']:[]),file,input]);}
  const result={file,sha256:await hashFile(file),input,sourceReference:reference,sourceSha256:reference.sha256,source,crs:'EPSG:4326',derivedInventory,record,evidenceRoot:sourceRoot,featureCount:0};
  for await(const feature of iterateStagedVector(result)){void feature;result.featureCount++;}
  if(!result.featureCount || derived && result.featureCount!==derivedInventory.featureCount)throw Error('Empty/incomplete staged vector');return result;
}
export async function verifyStagedVector(staged) {
  for(const ref of staged.derivedInventory?.supportingFiles??[])if(await hashFile(ref.file)!==ref.sha256)throw Error('Derived evidence checksum mutation');
  if(await hashFile(staged.file)!==staged.sha256 || await hashFile(staged.source)!==staged.sourceSha256)throw Error('Staged vector checksum mutation');
  if(staged.input && await hashFile(staged.input)!==staged.sourceSha256 || staged.sourceReference && await hashFile(await containedFile(staged.evidenceRoot,staged.sourceReference.file))!==staged.sourceSha256)throw Error('Staged/source reference checksum mutation');
}
export async function* iterateStagedVector(staged) {
  await verifyStagedVector(staged);
  const input=createReadStream(staged.file),lines=createInterface({input,crlfDelay:Infinity}),ids=new Set();let count=0;
  try {for await(let line of lines){if(line.startsWith(String.fromCharCode(30)))line=line.slice(1);if(!line.trim())continue;const feature=JSON.parse(line);checkVectorGeometry(feature.geometry,Boolean(staged.derivedInventory));const id=String(feature.id??count);if(ids.has(id))throw Error('Duplicate vector Feature ID');ids.add(id);count++;yield feature;}}
  finally{lines.close();input.destroy();}
  if(staged.featureCount && count!==staged.featureCount || await hashFile(staged.file)!==staged.sha256 || await hashFile(staged.source)!==staged.sourceSha256)throw Error('Late vector count/checksum mutation');
  await verifyStagedVector(staged);
}

import { open, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { assessReleasePoint } from '../../server/hazards/assess.mjs';
import { validateManifest, hazardIds, packageKey, nestByHazard, flatScenarios, pickScenario } from '../../shared/hazard-contract.mjs';
import { matchClass } from '../../server/hazards/assess.mjs';
import { createPool } from '../../server/db/pool.mjs';
import { createStore } from '../../server/hazards/store.mjs';
import { argumentsFrom, containedFile, sha256 } from './files.mjs';
export async function readArchiveSample(file, sample) {
  const archive=new PMTiles({ getKey:()=>file,async getBytes(offset,length){const handle=await open(file,'r');try{const buffer=Buffer.alloc(length);const {bytesRead}=await handle.read(buffer,0,length,offset);return {data:buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+bytesRead)};}finally{await handle.close();}} });
  const header=await archive.getHeader(),metadata=await archive.getMetadata();
  const tile=await archive.getZxy(sample.z,sample.x,sample.y);
  if(!tile)throw new Error('Expected validation tile absent');
  const decoded=new VectorTile(new PbfReader(tile.data));
  const layer=decoded.layers[sample.sourceLayer];if(!layer)throw new Error('Expected source layer absent');
  const features=Array.from({length:layer.length},(_,index)=>layer.feature(index).toGeoJSON(sample.x,sample.y,sample.z));
  return {header,metadata,features};
}
export async function validateReleaseAgainstCases(releaseId, validationSet, { store, artifactReader, productReport, sampleReader }) {
  const context=await store.getReleaseContext(releaseId,['accepted','published']);
  const blockers=[],caseResults=[],archiveHashes={};
  if(!context)return {releaseId,passed:false,synthetic:false,blockers:['Accepted release unavailable'],caseResults,inputHashes:{},gisReview:null,productChecks:{rangeDelivery:false,archiveHashes}};
  const synthetic=Boolean(context.synthetic||context.boundaryRecord?.synthetic||context.hazardPackages.some(h=>h.sourceRecords.some(r=>r.synthetic)));
  const records=[...context.hazardPackages.flatMap(h=>h.sourceRecords),context.boundaryRecord].filter(Boolean);
  for(const record of records)if(validationSet.inputHashes?.[record.componentId]!==record.sha256)blockers.push(`Source hash mismatch: ${record.componentId}`);
  if(!validationSet.gisReview?.independent||!validationSet.gisReview.reviewer||!validationSet.gisReview.evidenceRef)blockers.push('Independent original-file GIS review missing');
  if(!validationSet.cases?.length)blockers.push('Versioned original-source cases missing');
  const required=['interior','boundary','either_side','overlap','hole','multipart','coverage_unverified','coastal','inland','outside_pilot','subtype'];
  for(const kind of required)if(!validationSet.cases?.some(item=>item.kind===kind))blockers.push(`Required validation class missing: ${kind}`);
  if(!validationSet.nodataEvidence)blockers.push('Explicit nodata case or documented absence evidence required');
  const expectationKeys=['state','reason','classification','coverageStatus','sourceClassifications'];
  const nested=nestByHazard(context.hazardPackages,context.defaultScenarios??{},'scenarios'),packageKeys=context.hazardPackages.map(packageKey).sort();
  // An expectation without scenarioId targets its hazard's default scenario.
  const expectationKey=expected=>`${expected.hazardId}:${expected.scenarioId??nested.find(h=>h.hazardId===expected.hazardId)?.defaultScenario}`;
  for(const item of validationSet.cases??[]){
    try{
      if(!Array.isArray(item.expected)||JSON.stringify(item.expected.map(expectationKey).sort())!==JSON.stringify(packageKeys)||item.expected.some(expected=>!hazardIds.includes(expected.hazardId)||expectationKeys.some(key=>!Object.hasOwn(expected,key))||!Array.isArray(expected.sourceClassifications)))throw new Error('Complete outcomes and original attributes for every hazard scenario required');
      const actual=await assessReleasePoint(item.point,context,{store});
      for(const expectation of item.expected){
        const result=pickScenario(actual.hazards.find(h=>h.hazardId===expectation.hazardId),expectation.scenarioId);
        for(const key of expectationKeys)if(JSON.stringify(result[key])!==JSON.stringify(expectation[key]))throw new Error(`Expected original-source ${key} differs`);
      }
      caseResults.push({id:item.id,passed:true});
    }catch(error){caseResults.push({id:item.id,passed:false,reason:error.message});blockers.push(`Validation case failed: ${item.id}`);}
  }
  for(const record of records.filter(record=>record.kind==='hazard'))for(const mapping of record.classMapping) {
    const witnessed=(validationSet.cases??[]).some(item=>item.expected?.some(expected=>expected.sourceClassifications?.some(candidate=>candidate.componentId===record.componentId&&Object.entries(mapping.values).every(([field,value])=>Object.is(candidate.values?.[field],value)))));
    if(!witnessed)blockers.push(`Original class case missing: ${record.componentId}/${mapping.displayClass}`);
  }
  let manifest=null;
  if(productReport?.releaseId===releaseId){
    manifest={schemaVersion:2,releaseId,publishedAt:new Date().toISOString(),pilotBoundary:{datasetId:context.boundaryRecord.datasetId,datasetVersion:context.boundaryRecord.datasetVersion,source:context.boundaryRecord.source,product:productReport.boundaryProduct},hazards:nestByHazard(productReport.hazardPackages,context.defaultScenarios??{},'scenarios'),updateWarning:null};
    try{validateManifest(manifest);}catch{blockers.push('Invalid map/assessment release manifest');manifest=null;}
    const products=manifest?[...flatScenarios(manifest.hazards).flatMap(h=>h.products),manifest.pilotBoundary.product]:[];
    if(JSON.stringify(productReport.products)!==JSON.stringify(products))blockers.push('Product inventory differs from required manifest archives');
    for(const product of products){
      try{const bytes=await artifactReader(product);if(sha256(bytes)!==product.sha256)throw new Error();archiveHashes[product.url]=product.sha256;}catch{blockers.push(`Artifact checksum unavailable: ${product.componentId}`);}
    }
    for(const product of products){
      const samples=validationSet.tileSamples?.filter(item=>item.url===product.url)??[];
      if(!samples.length)blockers.push(`Decoded tile expectations missing: ${product.componentId}`);
      for(const sample of samples)try{
        if(!sample.expectedProperties?.componentId||(product.kind==='hazard'&&!sample.expectedProperties.sourceFeatureId))throw new Error('Original component and feature expectations required');
        const decoded=await sampleReader(product,{...sample,sourceLayer:product.sourceLayer});
        if(!decoded.features.some(feature=>Object.entries(sample.expectedProperties??{}).every(([field,value])=>Object.is(feature.properties[field],value))))throw new Error('Expected attributes absent');
        if(product.kind==='hazard'){
          const pkg=manifest&&flatScenarios(manifest.hazards).find(h=>h.products.some(p=>p.url===product.url));
          const record=pkg?.sourceRecords.find(record=>record.datasetId===product.datasetId&&(product.componentId===record.componentId||product.componentId===`${record.componentId}-${product.kind}`));
          if(!record||Object.keys(record.classMapping[0].values).some(field=>!Object.hasOwn(sample.expectedProperties,field))||decoded.features.some(feature=>feature.properties.componentId!==record.componentId||matchClass(feature.properties,record.classMapping)?.displayClass!==feature.properties.displayClass))throw new Error('Unsupported decoded source class/attributes');
        }
      }catch{blockers.push(`Decoded map sample failed: ${product.componentId}`);}
    }
  }else blockers.push('Matching immutable product report required');
  // These checks require reviewed independent edge inspection and actual staging delivery.
  const rangeDelivery=Boolean(validationSet.deliveryReview?.passed&&validationSet.deliveryReview.evidenceRef);
  if(!rangeDelivery)blockers.push('Actual HTTP range/cache delivery review missing');
  if(!validationSet.edgeReview?.passed||!validationSet.edgeReview.evidenceRef)blockers.push('Tile edge/pilot-coverage inspection missing');
  return {releaseId,synthetic,passed:blockers.length===0,inputHashes:validationSet.inputHashes??{},caseResults,blockers,gisReview:validationSet.gisReview??null,manifest,productChecks:{rangeDelivery,archiveHashes,edgeReview:validationSet.edgeReview??null}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  let pool;
  try{
    const args=argumentsFrom(process.argv.slice(2)),cases=JSON.parse(await readFile(args.cases,'utf8')),products=JSON.parse(await readFile(args['product-report'],'utf8'));
    pool=createPool();const productFile=product=>containedFile(products.directory,`${product.datasetId}/${product.componentId}.pmtiles`);
    const report=await validateReleaseAgainstCases(args.release,cases,{store:createStore(pool),productReport:products,artifactReader:async product=>readFile(await productFile(product)),sampleReader:async(product,sample)=>readArchiveSample(await productFile(product),sample)});
    await writeFile(args.report,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,synthetic:report.synthetic,blockers:report.blockers}));if(!report.passed)process.exitCode=1;
  }catch{console.error('Validation failed: original source cases, runtime or map evidence unavailable.');process.exitCode=1;}
  finally{await pool?.end();}
}

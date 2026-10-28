import { flatScenarios } from '../../shared/hazard-contract.mjs';
import { syntheticManifest, syntheticSource, digest } from './hazard-fixtures.mjs';
import { sha256 } from '../../tools/hazards/files.mjs';
export function syntheticValidation() {
 const manifest=syntheticManifest(),bytes=Buffer.from('Synthetic archive bytes used only by mocked decoder');
 const products=[...flatScenarios(manifest.hazards).flatMap(h=>h.products),manifest.pilotBoundary.product];
 for(const product of products)product.sha256=sha256(bytes);
 const boundaryRecord=syntheticSource({kind:'boundary',hazardId:null,componentId:'boundary',datasetId:'synthetic-boundary',scenario:null,coverage:null,classMapping:[]});
 const context={releaseId:manifest.releaseId,boundaryId:'boundary',boundaryRecord,synthetic:true,hazardPackages:flatScenarios(manifest.hazards)};
 const expected=(code,outside)=>flatScenarios(manifest.hazards).map(h=>{
  const record=h.sourceRecords[0];
  return {hazardId:h.hazardId,state:outside?'unavailable':'available',reason:outside?'outside_pilot':null,classification:outside?null:`Synthetic ${code}`,coverageStatus:outside?'outside_pilot':'supported_at_point',sourceClassifications:outside?[]:[{componentId:record.componentId,datasetId:record.datasetId,datasetVersion:record.datasetVersion,featureId:'f',subtype:record.subtype,values:{code},source:record.source}]};
 });
 const kinds=['interior','boundary','either_side','overlap','hole','multipart','coverage_unverified','coastal','inland','outside_pilot','subtype'];
 const cases=kinds.map(kind=>({id:`synthetic-${kind}`,kind,point:{latitude:kind==='outside_pilot'?3:0.5,longitude:0.5},expected:expected('A',kind==='outside_pilot')}));
 cases.push({id:'synthetic-B',kind:'interior',point:{latitude:0.6,longitude:0.6},expected:expected('B',false)});
 const validationSet={releaseId:manifest.releaseId,inputHashes:Object.fromEntries([...flatScenarios(manifest.hazards).flatMap(h=>h.sourceRecords),boundaryRecord].map(r=>[r.componentId,digest])),cases,gisReview:{independent:true,reviewer:'Synthetic reviewer',evidenceRef:'Synthetic evidence only'},nodataEvidence:{status:'absent',evidenceRef:'Synthetic evidence only'},edgeReview:{passed:true,evidenceRef:'Synthetic evidence only'},deliveryReview:{passed:true,evidenceRef:'Synthetic evidence only'},tileSamples:products.map(product=>({url:product.url,z:0,x:0,y:0,expectedProperties:{componentId:product.componentId,sourceFeatureId:'f',code:'A',displayClass:'Synthetic A'}}))};
 const store={getReleaseContext:async()=>context,isEligible:async point=>point.latitude!==3,queryComponent:async point=>({coverage:true,nodata:false,features:[{feature_id:'f',attributes:{code:point.latitude===0.6?'B':'A'}}]})};
 const deps={store,productReport:{releaseId:manifest.releaseId,products,hazardPackages:flatScenarios(manifest.hazards),boundaryProduct:manifest.pilotBoundary.product},artifactReader:async()=>bytes,sampleReader:async product=>({features:[{properties:{componentId:product.componentId,sourceFeatureId:'f',code:'A',displayClass:'Synthetic A'}}]})};
 return {manifest,context,validationSet,deps};
}

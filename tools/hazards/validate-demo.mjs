import { isDeepStrictEqual } from 'node:util';
import { validateManifest, packageKey, nestByHazard, flatScenarios, pickScenario } from '../../shared/hazard-contract.mjs';
import { buildDemoManifest } from '../../server/hazards/demo-store.mjs';
import { assessReleasePoint } from '../../server/hazards/assess.mjs';
import { sha256 } from './files.mjs';
import { mapPolicyIdentity } from './map-policy.mjs';

export async function validateDemo(releaseId,{store,productReport,artifactReader,cases,sampleReader,tileSamples=[]}) {
  const context=await store.getReleaseContext(releaseId,['accepted']),blockers=[],caseResults=[],archiveHashes={};
  if(!context?.demo || context.releaseId!==releaseId)return {passed:false,blockers:['Matching accepted private demo required'],releaseEligible:false};
  const records=[...context.hazardPackages.flatMap(h=>h.sourceRecords),context.boundaryRecord],geometryProvenance=context.hazardPackages.flatMap(h=>h.sourceRecords.filter(r=>r.geometryProcessing).map(r=>({componentId:r.componentId,...r.geometryProcessing}))),policy=productReport?.mapPolicy;
  if(records.some(r=>r.usage!=='demo'||r.approval.status!=='demo-verified'))blockers.push('Every source must retain explicit demo verification');
  if(productReport?.usage!=='demo'||productReport.releaseId!==releaseId)blockers.push('Matching demo product report required');
  if(productReport?.boundaryProduct?.datasetId!==context.boundaryRecord.datasetId)blockers.push('Boundary product/source identity mismatch');
  const packageKeys=context.hazardPackages.map(packageKey).sort(),nested=nestByHazard(context.hazardPackages,context.defaultScenarios??{},'scenarios');
  const expectationKey=expected=>`${expected.hazardId}:${expected.scenarioId??nested.find(h=>h.hazardId===expected.hazardId)?.defaultScenario}`;
  if(!isDeepStrictEqual((productReport?.hazardPackages??[]).map(packageKey).sort(),packageKeys))blockers.push('Complete unique hazard products required');
  if(!policy || policy.blockers.length || policy.inventorySha256!==sha256(JSON.stringify(policy.inventory)) || policy.policySha256!==mapPolicyIdentity(context,productReport.displayConfig))blockers.push('Map policy/source identity mismatch');
  if(!isDeepStrictEqual(productReport.geometryProvenance??[],geometryProvenance))blockers.push('Geometry acceptance/export/lineage identity mismatch');
  for(const pkg of productReport?.hazardPackages??[]) {
    const source=context.hazardPackages.find(h=>packageKey(h)===packageKey(pkg));
    if(!source || !isDeepStrictEqual(source.sourceRecords,pkg.sourceRecords) || source.datasetVersion!==pkg.datasetVersion)blockers.push('Products/source identity mismatch');
  }
  let manifest=null;
  try{manifest=validateManifest(buildDemoManifest(context,productReport));}catch{blockers.push('Complete demo manifest required');}
  if(manifest) {
    for(const pkg of flatScenarios(manifest.hazards))for(const record of pkg.sourceRecords)if(!pkg.products.some(p=>p.kind==='hazard' && p.datasetId===record.datasetId && [record.componentId,record.componentId+'-hazard'].includes(p.componentId)))blockers.push('Required component map product missing: '+record.componentId);
    const products=[...flatScenarios(manifest.hazards).flatMap(h=>h.products),manifest.pilotBoundary.product];
    if(!isDeepStrictEqual(products,productReport.products))blockers.push('Changed product manifest inventory');
    for(const product of products)try{const bytes=await artifactReader(product);if(sha256(bytes)!==product.sha256)throw Error();archiveHashes[product.url]=product.sha256;}catch{blockers.push('Product artifact checksum mismatch: '+product.componentId);}
    if(sampleReader)for(const product of products){const samples=tileSamples.filter(s=>s.url===product.url);if(!samples.length)blockers.push('Decoded sample missing: '+product.componentId);for(const sample of samples)try{const decoded=await sampleReader(product,sample);if(!decoded.features.some(f=>Object.entries(sample.expectedProperties).every(([k,v])=>Object.is(f.properties[k],v))))throw Error();}catch{blockers.push('Decoded demo product mismatch: '+product.componentId);}}
  }
  if(!cases?.length)blockers.push('Automated demo case observations required');
  for(const item of cases??[])try{
    const actual=await assessReleasePoint(item.point,context,{store});
    if(!Array.isArray(item.expected) || !isDeepStrictEqual(item.expected.map(expectationKey).sort(),packageKeys))throw Error('Expectations for every hazard scenario required');
    for(const expected of item.expected){const result=pickScenario(actual.hazards.find(h=>h.hazardId===expected.hazardId),expected.scenarioId);for(const field of ['state','reason','classification','coverageStatus','classificationBasis'])if(!Object.is(result[field],expected[field]))throw Error('Demo uncertainty/classification mismatch');if(expected.featureIds && !isDeepStrictEqual(result.sourceClassifications.map(s=>s.featureId).sort(),[...expected.featureIds].sort()))throw Error('Source FID observation mismatch');}
    caseResults.push({id:item.id,passed:true});
  }catch(error){caseResults.push({id:item.id,passed:false,reason:error.message});blockers.push('Automated demo case failed: '+item.id);}
  return {schemaVersion:1,purpose:'private-demo-validation',usage:'demo',releaseId,synthetic:Boolean(context.synthetic),actualBatangas:!context.synthetic&&records.every(r=>!r.synthetic),independentGisSignoff:false,releaseEligible:false,passed:blockers.length===0,blockers,manifest,inputHashes:Object.fromEntries(records.map(r=>[r.componentId,r.sha256])),geometryProvenance,mapPolicy:policy,caseEvidenceSha256:sha256(JSON.stringify(cases??[])),caseResults,productChecks:{archiveHashes,decoded:Boolean(sampleReader)}};
}

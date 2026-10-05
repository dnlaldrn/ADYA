import { mkdir, mkdtemp, readFile, writeFile, realpath, copyFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashFile, executeWorker } from './geometry-research.mjs';
import { verifyResearchPacket, verifyAcceptanceReview } from './geometry-acceptance-packet.mjs';
import { renderAcceptanceReport } from './geometry-acceptance-report.mjs';

async function destination(file) {
  try{return await realpath(file);}catch(error){if(error.code!=='ENOENT')throw error;return path.join(await destination(path.dirname(file)),path.basename(file));}
}
export async function acceptanceDirectory(options) {
  const output=await destination(path.resolve(options.outputRoot));
  for(const name of ['packetRoot','sourceRoot','evidenceRoot']) {
    const source=await realpath(options[name]),fold=p=>process.platform==='win32'?p.toLowerCase():p;
    const relations=name==='evidenceRoot'?[[output,source]]:[[output,source],[source,output]];
    if(relations.some(([a,b])=>fold(a)===fold(b) || fold(b).startsWith(fold(a)+path.sep)))throw Error('Source/output overlap');
  }
  await mkdir(output,{recursive:true});if(await realpath(output)!==output)throw Error('Output root mutation');
  return mkdtemp(path.join(output,'run-'));
}
export function deferredWorksheet(inventory) {
  const rationale='Independent review decisions have not been supplied.';
  return {schemaVersion:1,purpose:'geometry-acceptance-review',research:{file:'manifest.json',sha256:inventory.manifestHash},sources:inventory.sources.map(s=>({sourceId:s.sourceId,hazardId:s.hazardId,archiveSha256:s.sha256,layerMember:s.layerMember,method:null,disposition:'deferred',reviewer:null,reviewedAt:null,rationale,evidenceRefs:[],features:inventory.features.filter(f=>f.sourceId===s.sourceId).map(f=>({featureId:f.featureId,disposition:'deferred',rationale,evidenceRefs:[]})),pairs:inventory.pairs.filter(p=>p.sourceId===s.sourceId).map(p=>({featureIds:p.featureIds,disposition:'deferred',rationale,evidenceRefs:[],artifacts:p.artifacts,interpretation:'defer'}))}))};
}
export async function prepareAcceptance(options) {
  const directory=await acceptanceDirectory(options);
  try {
    const inventory=await verifyResearchPacket(options),worksheet=deferredWorksheet(inventory);
    await writeFile(path.join(directory,'verified-inventory.json'),JSON.stringify(inventory),{flag:'wx'});
    const execution=await executeWorker(options.python,[fileURLToPath(new URL('./geometry-acceptance-worker.py',import.meta.url)),'--packet',path.resolve(options.packetRoot),'--inventory',path.join(directory,'verified-inventory.json'),'--output',path.join(directory,'intersection-inventory.json')]);
    await writeFile(path.join(directory,'worker.log'),execution.stderr??'',{flag:'wx'});
    if(execution.exitCode!==0)throw Error('Intersection inventory worker failed; inspect private worker.log');
    const intersections=JSON.parse(await readFile(path.join(directory,'intersection-inventory.json'),'utf8'));
    const checked=await verifyResearchPacket(options);if(checked.manifestHash!==inventory.manifestHash)throw Error('Research mutation after worker');
    await writeFile(path.join(directory,'worksheet.json'),JSON.stringify(worksheet,null,2),{flag:'wx'});
    const panels=JSON.parse(await readFile(path.join(options.packetRoot,'visual-data.json'),'utf8'));
    const prefix=path.relative(directory,path.resolve(options.packetRoot)).split(path.sep).map(encodeURIComponent).join('/')+'/';
    await writeFile(path.join(directory,'report.html'),renderAcceptanceReport({inventory:{...inventory,artifactPrefix:prefix},worksheet,panels,intersections}),{flag:'wx'});
    const artifactHashes={};for(const file of ['verified-inventory.json','worksheet.json','intersection-inventory.json','report.html'])artifactHashes[file]=await hashFile(path.join(directory,file));
    await writeFile(path.join(directory,'preparation-manifest.json'),JSON.stringify({schemaVersion:1,purpose:'geometry-acceptance-preparation',approvalStatus:'not-approved',releaseEligible:false,research:{file:'manifest.json',sha256:inventory.manifestHash},artifactHashes},null,2),{flag:'wx'});
    return {status:'not-approved',directory,blockers:inventory.sources.map(s=>`${s.sourceId}: independent decisions required`)};
  } catch(error) {
    await writeFile(path.join(directory,'failure.json'),JSON.stringify({status:'failed',releaseEligible:false,reason:error.message}),{flag:'wx'});return {status:'failed',directory,blockers:[error.message]};
  }
}
export async function exportAcceptance(options,dependencies={}) {
  const directory=await acceptanceDirectory(options);
  try {
    const inventory=await verifyResearchPacket(options),review=await verifyAcceptanceReview({...options,inventory});
    if(review.blockers.length){await writeFile(path.join(directory,'blocked.json'),JSON.stringify({status:'blocked',releaseEligible:false,blockers:review.blockers}),{flag:'wx'});return {status:'blocked',directory,blockers:review.blockers};}
    await writeFile(path.join(directory,'verified-inventory.json'),JSON.stringify(inventory),{flag:'wx'});
    await writeFile(path.join(directory,'verified-review.json'),JSON.stringify({...review,researchManifestSha256:inventory.manifestHash}),{flag:'wx'});
    const exported=path.join(directory,'exports'),worker=dependencies.executeWorker??executeWorker;
    const execution=await worker(options.python,[fileURLToPath(new URL('./geometry-acceptance-worker.py',import.meta.url)),'--mode','export','--packet',path.resolve(options.packetRoot),'--inventory',path.join(directory,'verified-inventory.json'),'--review',path.join(directory,'verified-review.json'),'--output',exported]);
    await writeFile(path.join(directory,'worker.log'),execution.stderr??'',{flag:'wx'});
    if(execution.exitCode!==0)throw Error('Export worker failed; inspect private worker.log');
    const result=JSON.parse(await readFile(path.join(exported,'worker-result.json'),'utf8'));
    if(Object.keys(result).some(k=>!['sourceInventory','artifactHashes','toolVersions'].includes(k)) || result.sourceInventory?.length!==3)throw Error('Incomplete export worker accounting');
    const expected=inventory.sources.flatMap(s=>[`${s.sourceId}.geojsonl`,`${s.sourceId}-lineage.jsonl`]).sort();
    if(JSON.stringify(Object.keys(result.artifactHashes).sort())!==JSON.stringify(expected) || (await readdir(exported)).some(file=>!expected.includes(file) && file!=='worker-result.json'))throw Error('Unexpected export artifacts/finalization markers');
    for(const file of expected)if(await hashFile(path.join(exported,file))!==result.artifactHashes[file])throw Error('Export artifact checksum mismatch');
    for(const source of result.sourceInventory) {
      const original=inventory.sources.find(s=>s.sourceId===source.sourceId),features=inventory.features.filter(f=>f.sourceId===source.sourceId),method=review.sources.find(s=>s.sourceId===source.sourceId)?.method;
      if(!original || source.featureCount!==features.length || JSON.stringify(source.featureIds)!==JSON.stringify(features.map(f=>f.featureId)) || source.pieceCount!==features.reduce((n,f)=>n+f.candidates[method].pieces,0))throw Error('Export lineage/count mismatch');
    }
    const rechecked=await verifyResearchPacket(options),decisions=await verifyAcceptanceReview({...options,inventory:rechecked});
    if(rechecked.manifestHash!==inventory.manifestHash || decisions.reviewHash!==review.reviewHash)throw Error('Research/review mutation during export');
    await copyFile(path.join(options.packetRoot,'manifest.json'),path.join(exported,'research-manifest.json'),1);
    await copyFile(options.reviewPath,path.join(exported,'acceptance-review.json'),1);
    if(await hashFile(path.join(exported,'research-manifest.json'))!==inventory.manifestHash || await hashFile(path.join(exported,'acceptance-review.json'))!==review.reviewHash)throw Error('Staged decision checksum mismatch');
    const toolVersions={...result.toolVersions,Node:process.version},artifactHashes={...result.artifactHashes,'research-manifest.json':inventory.manifestHash,'acceptance-review.json':review.reviewHash};
    for(const file of expected)if(await hashFile(path.join(exported,file))!==artifactHashes[file])throw Error('Late export artifact mutation');
    await writeFile(path.join(exported,'export-manifest.json'),JSON.stringify({schemaVersion:1,purpose:'geometry-accepted-export',geometryAccepted:true,releaseEligible:false,...(review.usage?{usage:review.usage}:{}),research:{file:'research-manifest.json',sha256:inventory.manifestHash},review:{file:'acceptance-review.json',sha256:review.reviewHash},evidenceHashes:review.evidenceHashes,toolVersions,sourceInventory:result.sourceInventory.map(s=>({...s,source:inventory.sources.find(o=>o.sourceId===s.sourceId),method:review.sources.find(o=>o.sourceId===s.sourceId).method})),artifactHashes},null,2),{flag:'wx'});
    return {status:'geometry-accepted',directory:exported,blockers:[]};
  } catch(error) {
    await writeFile(path.join(directory,'failure.json'),JSON.stringify({status:'failed',releaseEligible:false,reason:error.message}),{flag:'wx'});return {status:'failed',directory,blockers:[error.message]};
  }
}
export function acceptanceArguments(argv) {
  const names={'mode':'mode','packet-root':'packetRoot','source-root':'sourceRoot','evidence-root':'evidenceRoot','output-root':'outputRoot','python':'python','review':'reviewPath'},args={};
  for(let i=0;i<argv.length;i+=2){const flag=argv[i],key=names[flag?.slice(2)];if(!flag?.startsWith('--') || !key || key in args || !argv[i+1] || argv[i+1].startsWith('--'))throw Error('Unknown, duplicate or missing acceptance argument');args[key]=argv[i+1];}
  if(!['prepare','export'].includes(args.mode) || ['packetRoot','sourceRoot','evidenceRoot','outputRoot','python'].some(k=>!args[k]) || (args.mode==='export')!==('reviewPath' in args))throw Error('Acceptance mode requires roots, python and review only for export');return args;
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try{const args=acceptanceArguments(process.argv.slice(2)),result=await(args.mode==='export'?exportAcceptance(args):prepareAcceptance(args));console.log(JSON.stringify(result));if(['failed','blocked'].includes(result.status))process.exitCode=1;}
  catch(error){console.error(error.message);process.exitCode=1;}
}

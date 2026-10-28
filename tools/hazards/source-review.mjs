import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { reviewSource } from '../../server/hazards/registry.mjs';
import { argumentsFrom, verifiedFile, containedFile,sha256 } from './files.mjs';
import { hashFile } from './geometry-research.mjs';
import { verifyDerivedSource } from './reviewed-export.mjs';
import { verifyAutomatedSource } from './automated-export.mjs';
async function evidenceSnapshot(evidenceRoot) {
  const indexFile=await containedFile(evidenceRoot,'evidence.json'),bytes=await readFile(indexFile),index=JSON.parse(bytes);
  const evidence=[],supportingFiles=[{file:indexFile,sha256:sha256(bytes),root:evidenceRoot,relative:'evidence.json'}];
  for (const item of index) { const {file}=await verifiedFile(evidenceRoot, item); evidence.push({ ...item, verified: true });supportingFiles.push({file,sha256:item.sha256,root:evidenceRoot,relative:item.path}); }
  await verifyReviewFiles(supportingFiles);return {evidence,supportingFiles};
}
export async function loadEvidence(evidenceRoot){return (await evidenceSnapshot(evidenceRoot)).evidence;}
export async function verifyReviewFiles(files){for(const ref of files){const file=ref.root?await containedFile(ref.root,ref.relative):ref.file;if(await hashFile(file)!==ref.sha256)throw Error('Reviewed evidence/record checksum mutation');}}
export async function reviewRecordFile(recordPath, evidenceRoot) {
  const bytes=await readFile(recordPath),record=JSON.parse(bytes),{evidence,supportingFiles}=await evidenceSnapshot(evidenceRoot);
  supportingFiles.push({file:recordPath,sha256:sha256(bytes)});
  const result = reviewSource(record, evidence);
  if(record.geometryProcessing) {
    try {result.derivedInventory=await (record.geometryProcessing.schemaVersion===2?verifyAutomatedSource:verifyDerivedSource)(record,evidenceRoot);}catch(error){result.approved=false;result.blockers.push(`Derived provenance: ${error.message}`);}
  }
  if (result.approved && await hashFile(await containedFile(evidenceRoot,record.sourceFile))!==record.sha256)throw Error('Source checksum mismatch');
  return { record, evidence, supportingFiles,...result };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = argumentsFrom(process.argv.slice(2));
    const result = await reviewRecordFile(args.record, args['evidence-root']);
    console.log(JSON.stringify({ approved: result.approved, blockers: result.blockers }));
    if (!result.approved) process.exitCode = 1;
  } catch { console.error('Source review failed: required record, retained evidence or checksum unavailable.'); process.exitCode = 1; }
}

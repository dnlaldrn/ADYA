import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { acceptanceInventory, acceptanceReview, syntheticPacket } from '../helpers/geometry-acceptance-fixtures.mjs';
import { hashFile } from '../../tools/hazards/geometry-research.mjs';
import { sha256 } from '../../tools/hazards/files.mjs';

test('strict review permits deferred worksheet and binds every source, FID and pair', async()=>{
  const {validateAcceptanceReview}=await import('../../tools/hazards/geometry-acceptance-contract.mjs');
  const inventory=acceptanceInventory(), review=acceptanceReview(inventory);
  const result=validateAcceptanceReview(review,inventory);
  assert.equal(result.sources[0].disposition,'deferred'); assert.notEqual(result,review);
  for(const mutate of [r=>r.approved=true,r=>r.sources.pop(),r=>r.sources[0].extra=true,r=>r.sources[0].archiveSha256='0'.repeat(64),r=>r.sources[0].features.pop(),r=>r.sources[0].features.push(r.sources[0].features[0]),r=>r.sources[0].pairs=[],r=>r.sources[0].pairs[0].artifacts.structure.sha256='0'.repeat(64),r=>r.sources[0].method='automatic',r=>r.research.sha256='0'.repeat(64)]) {
    const value=structuredClone(review);mutate(value);assert.throws(()=>validateAcceptanceReview(value,inventory));
  }
});
test('export refuses deferred decisions and cannot leave a completed manifest',async()=>{
  const {verifyResearchPacket}=await import('../../tools/hazards/geometry-acceptance-packet.mjs');const {exportAcceptance,deferredWorksheet}=await import('../../tools/hazards/geometry-acceptance.mjs');
  const f=await syntheticPacket(),inventory=await verifyResearchPacket(f),evidenceRoot=path.join(f.root,'evidence');await mkdir(evidenceRoot);
  const reviewPath=path.join(f.root,'review.json');await writeFile(reviewPath,JSON.stringify(deferredWorksheet(inventory)));
  const result=await exportAcceptance({...f,evidenceRoot,reviewPath,outputRoot:path.join(f.root,'exports'),python:'must-not-run'});
  assert.equal(result.status,'blocked');assert.equal(result.blockers.length,3);
  await assert.rejects(readFile(path.join(result.directory,'export-manifest.json')));
});
test('late failed export worker leaves no completed export manifest',async()=>{
  const {verifyResearchPacket}=await import('../../tools/hazards/geometry-acceptance-packet.mjs');const {exportAcceptance}=await import('../../tools/hazards/geometry-acceptance.mjs');
  const f=await syntheticPacket(),inventory=await verifyResearchPacket(f),evidenceRoot=path.join(f.root,'evidence');await mkdir(evidenceRoot);await writeFile(path.join(evidenceRoot,'review.txt'),'independent review');
  const reviewPath=path.join(f.root,'review.json');await writeFile(reviewPath,JSON.stringify(acceptanceReview(inventory,true)));
  const result=await exportAcceptance({...f,evidenceRoot,reviewPath,outputRoot:path.join(f.root,'exports'),python:'injected',executeWorker:async()=>({exitCode:1,stderr:'Late native write fault'})});
  assert.equal(result.status,'failed');await assert.rejects(readFile(path.join(result.directory,'exports/export-manifest.json')));
});
test('rehashed nonempty difference geometry cannot masquerade as empty metrics',async()=>{
  const {verifyResearchPacket}=await import('../../tools/hazards/geometry-acceptance-packet.mjs');const f=await syntheticPacket();
  const artifact='changes/flood-0-symmetric-difference.geojson',bytes=JSON.stringify({type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,0]]]});await writeFile(path.join(f.packetRoot,artifact),bytes);
  const workerPath=path.join(f.packetRoot,'worker-result.json'),worker=JSON.parse(await readFile(workerPath,'utf8'));worker.artifactHashes[artifact]=sha256(bytes);await writeFile(workerPath,JSON.stringify(worker));
  const file=path.join(f.packetRoot,'manifest.json'),manifest=JSON.parse(await readFile(file,'utf8'));manifest.artifactHashes[artifact]=sha256(bytes);manifest.artifactHashes['worker-result.json']=await hashFile(workerPath);await writeFile(file,JSON.stringify(manifest));
  await assert.rejects(verifyResearchPacket(f),/nonempty/i);
});
test('incomplete packets, invented approvals and invalid-original truth are rejected',async()=>{
  const {verifyResearchPacket}=await import('../../tools/hazards/geometry-acceptance-packet.mjs');
  for(const mutate of [m=>m.runStatus='failed',m=>m.approved=true,m=>m.features[0].original.valid=false,m=>m.features[0].candidates.linework.lowerDimensions=1]) {
    const f=await syntheticPacket(),file=path.join(f.packetRoot,'manifest.json'),manifest=JSON.parse(await readFile(file,'utf8'));mutate(manifest);await writeFile(file,JSON.stringify(manifest));await assert.rejects(verifyResearchPacket(f));
  }
});
test('packet artifact junction escape and source archive mutation fail closed',async()=>{
  const {verifyResearchPacket}=await import('../../tools/hazards/geometry-acceptance-packet.mjs');
  const f=await syntheticPacket();await writeFile(path.join(f.sourceRoot,'inputs/flood.zip'),'changed');await assert.rejects(verifyResearchPacket(f),/checksum/i);
  const g=await syntheticPacket(),outside=path.join(g.root,'outside');await mkdir(outside);await writeFile(path.join(outside,'extra.json'),'{}');await symlink(outside,path.join(g.packetRoot,'escape'),process.platform==='win32'?'junction':'dir');
  const file=path.join(g.packetRoot,'manifest.json'),manifest=JSON.parse(await readFile(file,'utf8'));manifest.artifactHashes['escape/extra.json']=await hashFile(path.join(outside,'extra.json'));await writeFile(file,JSON.stringify(manifest));await assert.rejects(verifyResearchPacket(g),/outside/i);
});
test('packet verification binds every artifact, worker accounting and archive member',async()=>{
  const {verifyResearchPacket}=await import('../../tools/hazards/geometry-acceptance-packet.mjs');
  const f=await syntheticPacket(),inventory=await verifyResearchPacket(f);
  assert.equal(inventory.features.length,6);assert.equal(inventory.pairs.length,3);
  assert.ok(!('geometry' in inventory.features[0]));
  await writeFile(path.join(f.packetRoot,'pieces.jsonl'),'changed');await assert.rejects(verifyResearchPacket(f),/checksum/i);
});
test('accepted decisions need reviewer, exact time, rationale and per-feature/pair evidence',async()=>{
  const {validateAcceptanceReview}=await import('../../tools/hazards/geometry-acceptance-contract.mjs');
  const inventory=acceptanceInventory();assert.equal(validateAcceptanceReview(acceptanceReview(inventory,true),inventory).sources[0].method,'linework');
  for(const mutate of [s=>s.reviewer=null,s=>s.reviewedAt='yesterday',s=>s.reviewedAt='2026-02-30T00:00:00Z',s=>s.rationale=' ',s=>s.evidenceRefs=[],s=>s.features[0].evidenceRefs=[],s=>s.pairs[0].interpretation='defer',s=>s.pairs[0].evidenceRefs=[],s=>s.features[0].disposition='deferred']) {
    const value=acceptanceReview(inventory,true);mutate(value.sources[0]);assert.throws(()=>validateAcceptanceReview(value,inventory));
  }
});
test('verified review reports deferred/rejected blockers and detects changed evidence',async()=>{
  const {verifyAcceptanceReview}=await import('../../tools/hazards/geometry-acceptance-packet.mjs');
  const root=await mkdtemp(path.join(os.tmpdir(),'acceptance-review-'));const evidenceRoot=path.join(root,'evidence');await mkdir(evidenceRoot);
  const reviewPath=path.join(root,'review.json'),inventory=acceptanceInventory();
  await writeFile(reviewPath,JSON.stringify(acceptanceReview(inventory)));assert.equal((await verifyAcceptanceReview({reviewPath,evidenceRoot,inventory})).blockers.length,3);
  await writeFile(path.join(evidenceRoot,'review.txt'),'independent review');await writeFile(reviewPath,JSON.stringify(acceptanceReview(inventory,true)));
  assert.equal((await verifyAcceptanceReview({reviewPath,evidenceRoot,inventory})).blockers.length,0);
  await writeFile(path.join(evidenceRoot,'review.txt'),'changed');await assert.rejects(verifyAcceptanceReview({reviewPath,evidenceRoot,inventory}),/checksum/i);
});

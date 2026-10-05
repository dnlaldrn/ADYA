import { isDeepStrictEqual } from 'node:util';
import { safeRelative } from './geometry-research-contract.mjs';

export function requireAcceptance(condition,message) { if(!condition)throw new Error(message); }
function exact(value,keys) {
  requireAcceptance(value && typeof value==='object' && !Array.isArray(value) && isDeepStrictEqual(Object.keys(value).sort(),[...keys].sort()),'Unexpected acceptance properties');
}
function text(value) { return typeof value==='string' && value.trim().length>0; }
export function evidenceRef(value) {
  exact(value,['file','sha256']);safeRelative(value.file);
  requireAcceptance(/^[a-f0-9]{64}$/.test(value.sha256),'Invalid evidence checksum');
}
function decision(value) {
  requireAcceptance(['accepted','rejected','deferred'].includes(value.disposition) && text(value.rationale),'Missing disposition/rationale');
  requireAcceptance(Array.isArray(value.evidenceRefs),'Missing evidence references');
  const seen=new Set();
  for(const ref of value.evidenceRefs) {evidenceRef(ref);requireAcceptance(!seen.has(ref.file),'Duplicate evidence reference');seen.add(ref.file);}
  if(value.disposition==='accepted')requireAcceptance(value.evidenceRefs.length>0,'Accepted decision needs retained evidence');
}
function timestamp(value) {
  if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value))return false;
  const time=new Date(value);return Number.isFinite(time.getTime()) && time.toISOString()===value.replace(/Z$/,value.includes('.')?'Z':'.000Z');
}
export function validateAcceptanceReview(value,inventory) {
  exact(value,['schemaVersion','purpose','research','sources',...('usage' in value?['usage']:[])]);
  if('usage' in value)requireAcceptance(value.usage==='demo','Invalid acceptance usage');
  requireAcceptance(value.schemaVersion===1 && value.purpose==='geometry-acceptance-review','Invalid acceptance review purpose/version');
  evidenceRef(value.research);requireAcceptance(value.research.file==='manifest.json' && value.research.sha256===inventory.manifestHash,'Research identity mismatch');
  requireAcceptance(Array.isArray(value.sources) && value.sources.length===3 && inventory.sources.length===3,'Expected three exact sources');
  const seen=new Set();
  for(const s of value.sources) {
    exact(s,['sourceId','hazardId','archiveSha256','layerMember','method','disposition','reviewer','reviewedAt','rationale','evidenceRefs','features','pairs']);
    const original=inventory.sources.find(o=>o.sourceId===s.sourceId);
    requireAcceptance(original && !seen.has(s.sourceId) && s.hazardId===original.hazardId && s.archiveSha256===original.sha256 && s.layerMember===original.layerMember,'Source identity mismatch');seen.add(s.sourceId);
    decision(s);requireAcceptance(s.method===null || ['linework','structure'].includes(s.method),'Invalid method');
    requireAcceptance(s.reviewer===null || text(s.reviewer),'Invalid reviewer');requireAcceptance(s.reviewedAt===null || timestamp(s.reviewedAt),'Invalid review time');
    if(s.disposition==='accepted')requireAcceptance(s.method && text(s.reviewer) && timestamp(s.reviewedAt),'Accepted source needs method/reviewer/time');
    const expected=inventory.features.filter(f=>f.sourceId===s.sourceId),fids=new Set();
    requireAcceptance(Array.isArray(s.features) && s.features.length===expected.length,'Incomplete feature review');
    for(const f of s.features) {
      exact(f,['featureId','disposition','rationale','evidenceRefs']);decision(f);
      requireAcceptance(expected.some(o=>o.featureId===f.featureId) && !fids.has(f.featureId),'Missing/duplicate feature ID');fids.add(f.featureId);
      if(s.disposition==='accepted')requireAcceptance(f.disposition==='accepted','Source accepted with unresolved feature');
    }
    const pairs=inventory.pairs.filter(p=>p.sourceId===s.sourceId),pairIds=new Set();
    requireAcceptance(Array.isArray(s.pairs) && s.pairs.length===pairs.length,'Incomplete pair review');
    for(const p of s.pairs) {
      exact(p,['featureIds','disposition','rationale','evidenceRefs','artifacts','interpretation']);decision(p);
      const key=JSON.stringify(p.featureIds),original=pairs.find(o=>JSON.stringify(o.featureIds)===key);
      requireAcceptance(original && !pairIds.has(key),'Missing/duplicate/unsorted pair');pairIds.add(key);
      exact(p.artifacts,['linework','structure']);for(const ref of Object.values(p.artifacts))evidenceRef(ref);
      requireAcceptance(isDeepStrictEqual(p.artifacts,original.artifacts),'Both-method artifact reference mismatch');
      requireAcceptance(['preserve-ambiguity','documented-rule','reject','defer'].includes(p.interpretation),'Invalid pair interpretation');
      if(p.disposition==='accepted')requireAcceptance(['preserve-ambiguity','documented-rule'].includes(p.interpretation),'Accepted pair cannot reject/defer');
      if(s.disposition==='accepted')requireAcceptance(p.disposition==='accepted','Source accepted with unresolved pair');
    }
  }
  return structuredClone(value);
}

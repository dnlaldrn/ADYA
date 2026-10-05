import { renderResearchReport } from './geometry-research-report.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderAcceptanceReport({inventory,worksheet,panels,intersections}) {
  if(inventory.features.length>10000 || inventory.pairs.length>10000)throw Error('Review report inventory exceeds bounded presentation');
  const artifactHashes={...inventory.artifactHashes};
  for(const pair of inventory.pairs)for(const ref of Object.values(pair.artifacts))artifactHashes[ref.file]=ref.sha256;
  const content=worksheet.sources.map(s=>`<details><summary>${escape(s.sourceId)}: ${escape(s.disposition)}; ${s.features.length} FIDs and ${s.pairs.length} pairs</summary><p>${escape(s.rationale)}</p><pre>${escape(JSON.stringify(s,null,2))}</pre></details>`).join('');
  let html=renderResearchReport({features:inventory.features,artifactHashes,toolVersions:inventory.toolVersions,findingsStatus:'unresolved'},panels??{panels:[]});
  html=html.replace('<h2>Runtime and requested methods</h2>',`<h2>Acceptance worksheet: deferred</h2><p>Every original feature and pair requires a supplied independent decision. This generated worksheet is not-approved; release eligible: false. Choose one method per complete source only in a separate reviewed document.</p>${content}<h2>Actual intersection dimensions</h2><pre>${escape(JSON.stringify(intersections??{notice:'Dimension inventory unavailable'},null,2))}</pre><h2>Runtime and requested methods</h2>`);
  if(inventory.artifactPrefix) {
    const prefix=inventory.artifactPrefix;
    if(!/^(?:\.\.\/)*(?:[A-Za-z0-9_%.-]+\/)*$/.test(prefix))throw Error('Unsafe local artifact prefix');
    html=html.replace(/href="([^"]+)"/g,(_,file)=>`href="${prefix}${file}"`);
  }
  return html.replace('<title>ADYA geometry comparison: not-approved</title>','<title>ADYA geometry acceptance review: not-approved</title>');
}

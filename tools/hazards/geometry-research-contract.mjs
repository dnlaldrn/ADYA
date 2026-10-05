const hash = /^[a-f0-9]{64}$/;
export const METHODS = { linework: ['METHOD=LINEWORK'], structure: ['METHOD=STRUCTURE', 'KEEP_COLLAPSED=YES'] };
function exact(value, keys) {
  if (!value || Array.isArray(value) || typeof value !== 'object' || Object.keys(value).length !== keys.length || keys.some(k => !(k in value))) throw new Error('Unexpected research properties');
}
export function safeRelative(value) {
  if (typeof value !== 'string' || !value || value.includes('\\') || value.includes(':') || value.startsWith('/') || value.split('/').some(p => !p || p === '.' || p === '..') || [...value].some(c => c.charCodeAt(0) < 32)) throw new Error('Unsafe relative path');
  return value;
}
export function validateResearchInputs(value) {
  exact(value, ['schemaVersion', 'purpose', 'sources']);
  if (value.schemaVersion !== 1 || value.purpose !== 'geometry-research' || !Array.isArray(value.sources) || value.sources.length !== 3) throw new Error('Expected three research sources');
  const ids = new Set(), hazards = new Set(), archives = new Set();
  for (const s of value.sources) {
    exact(s, ['sourceId','hazardId','archive','sha256','layerMember','expectedCrs','members']);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(s.sourceId) || ids.has(s.sourceId)) throw new Error('Invalid or duplicate source ID');
    if (!['flood','landslide','surge'].includes(s.hazardId) || hazards.has(s.hazardId)) throw new Error('Invalid or duplicate hazard ID');
    ids.add(s.sourceId); hazards.add(s.hazardId);
    safeRelative(s.archive); safeRelative(s.layerMember);
    if (!s.archive.endsWith('.zip') || archives.has(s.archive.toLowerCase()) || !s.layerMember.endsWith('.shp') || !hash.test(s.sha256) || s.expectedCrs !== 'EPSG:4326') throw new Error('Invalid archive, hash, layer or CRS');
    archives.add(s.archive.toLowerCase());
    if (!Array.isArray(s.members) || !s.members.length) throw new Error('Missing member inventory');
    const names = new Set();
    for (const m of s.members) {
      exact(m, ['path','bytes','sha256']); safeRelative(m.path);
      if (names.has(m.path.toLowerCase()) || !Number.isSafeInteger(m.bytes) || m.bytes < 0 || !hash.test(m.sha256)) throw new Error('Invalid member inventory');
      names.add(m.path.toLowerCase());
    }
    for (const ext of ['shp','shx','dbf','prj']) if (!names.has(s.layerMember.slice(0,-3).toLowerCase() + ext)) throw new Error('Missing shapefile companion');
  }
  return structuredClone(value);
}
export function validateResearchResult(value) {
  if (['approved','accepted','published'].some(k => value && k in value)) throw new Error('Approval transitions forbidden');
  if (value?.schemaVersion !== 1 || value.purpose !== 'geometry-research' || value.approvalStatus !== 'not-approved' || value.releaseEligible !== false || !['completed','failed'].includes(value.runStatus) || !['comparison-only','unresolved'].includes(value.findingsStatus) || value.runStatus === 'failed' && value.findingsStatus !== 'unresolved') throw new Error('Invalid non-approval result');
  for (const k of ['inputHashes','toolVersions','settings','features','artifactHashes']) if (!(k in value)) throw new Error(`Missing ${k}`);
  if (!Array.isArray(value.features) || !value.artifactHashes || typeof value.artifactHashes !== 'object') throw new Error('Invalid result accounting');
  for (const [file, digest] of Object.entries(value.artifactHashes)) { safeRelative(file); if (!hash.test(digest)) throw new Error('Invalid artifact hash'); }
  return value;
}

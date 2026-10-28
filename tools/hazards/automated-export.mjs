import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual } from 'node:util';
import { validateSourceRecord } from '../../shared/hazard-contract.mjs';
import { containedFile } from './files.mjs';
import { hashFile } from './geometry-research.mjs';

function check(condition, message) { if (!condition) throw new Error(message); }
async function verified(root, reference) {
  const file = await containedFile(root, reference.file);
  check(await hashFile(file) === reference.sha256, `Automated evidence checksum mismatch: ${reference.file}`);
  return file;
}
const featureKeys = ['adyaGeometryProvenance', 'geometry', 'id', 'properties', 'type'];

// Verifies a geometryProcessing v2 (automated NOAH demo) export against its retained inventory and prepare report.
export async function verifyAutomatedSource(record, evidenceRoot) {
  validateSourceRecord(record);
  const p = record.geometryProcessing;
  check(p?.schemaVersion === 2, 'Automated provenance required');
  const inventoryFile = await verified(evidenceRoot, p.inventory), reportFile = await verified(evidenceRoot, p.prepareReport);
  const dataFile = await verified(evidenceRoot, { file: record.sourceFile, sha256: record.sha256 });
  const inventory = JSON.parse(await readFile(inventoryFile, 'utf8')), report = JSON.parse(await readFile(reportFile, 'utf8'));
  // Match hazard and scenario too: byte-identical inner zips could exist, and the record's label must be the archive's.
  const item = inventory.items.find(i => i.status === 'extracted' && i.inner.sha256 === p.archiveSha256 && i.hazard === record.hazardId && i.scenario === record.scenario?.id);
  check(item && isDeepStrictEqual(item.members, p.members) && p.layerMember.startsWith(item.dir + '/'), 'Original source identity/member mismatch');
  check(report.status === 'prepared', 'Rejected source cannot be imported');
  check(report.sourceId === p.sourceId && report.layerMember === p.layerMember && report.exportSha256 === p.exportSha256 && p.exportSha256 === record.sha256, 'Prepare report identity/checksum mismatch');
  let featureCount = 0;
  for await (const line of createInterface({ input: createReadStream(dataFile), crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    const feature = JSON.parse(line);
    check(isDeepStrictEqual(Object.keys(feature).sort(), featureKeys) && feature.type === 'Feature' && Number.isInteger(feature.id), 'Automated Feature shape mismatch');
    const provenance = feature.adyaGeometryProvenance;
    check(provenance?.schemaVersion === 2 && provenance.sourceId === p.sourceId && provenance.method === 'structure' && provenance.featureId === feature.id, 'Automated feature provenance mismatch');
    featureCount++;
  }
  check(featureCount === report.featureCount, 'Automated feature count mismatch');
  return { sourceId: p.sourceId, exportSha256: p.exportSha256, featureCount, supportingFiles: [{ file: inventoryFile, sha256: p.inventory.sha256 }, { file: reportFile, sha256: p.prepareReport.sha256 }, { file: dataFile, sha256: record.sha256 }] };
}

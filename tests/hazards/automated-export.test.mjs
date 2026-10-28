import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { sha256 } from '../../tools/hazards/files.mjs';
import { verifyAutomatedSource } from '../../tools/hazards/automated-export.mjs';
import { syntheticSource } from '../helpers/hazard-fixtures.mjs';

const dir = 'flood/flood-25yr/Batangas', sourceId = 'flood-25yr-batangas';
const members = ['shp', 'shx', 'dbf', 'prj'].map(ext => ({ path: `${dir}/B.${ext}`, bytes: 1, sha256: 'e'.repeat(64) }));
const feature = (id, method = 'structure') => JSON.stringify({ type: 'Feature', id, properties: { Var: 3 }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] }, adyaGeometryProvenance: { schemaVersion: 2, sourceId, layer: 'B', featureId: id, method, prepareRunId: 'run-1' } });

async function packet({ features = [feature(0), feature(1)], status = 'prepared', archiveSha256, scenarioId = 'flood-25yr' } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'adya-automated-'));
  const write = async (relative, text) => { await mkdir(path.dirname(path.join(root, relative)), { recursive: true }); await writeFile(path.join(root, relative), text); return { file: relative, sha256: sha256(Buffer.from(text)) }; };
  const data = features.join('\n') + '\n';
  const exported = await write(`prepared/${dir}/features.geojsonl`, data);
  const inventory = await write('extracted/inventory.json', JSON.stringify({ schemaVersion: 1, items: [{ hazard: 'flood', scenario: 'flood-25yr', province: 'Batangas', status: 'extracted', inner: { path: 'Flood/25yr/Batangas.zip', sha256: 'd'.repeat(64) }, dir, members }], documents: [] }));
  const report = await write(`prepared/${dir}/prepare-report.json`, JSON.stringify({ schemaVersion: 1, sourceId, status, reason: null, classField: 'Var', layerMember: `${dir}/B.shp`, features: [], featureCount: 2, gdalVersion: '3.6.2', geosVersion: '3.11.1', exportSha256: exported.sha256 }));
  const record = syntheticSource({
    usage: 'demo', approval: { status: 'demo-verified', reviewer: 'automated NOAH demo pipeline', reviewedAt: '2026-10-28T00:00:00.000Z' },
    sourceFile: exported.file, sha256: exported.sha256, scenario: { id: scenarioId, meaning: `${scenarioId} meaning`, evidenceRef: 'synthetic-document' },
    geometryProcessing: { schemaVersion: 2, automated: true, method: 'structure', sourceId, layerMember: `${dir}/B.shp`, inventory, prepareReport: report, archiveSha256: archiveSha256 ?? 'd'.repeat(64), members, exportSha256: exported.sha256 },
  });
  return { root, record };
}

test('verifies an automated export and reports its feature count', async () => {
  const { root, record } = await packet();
  try {
    const result = await verifyAutomatedSource(record, root);
    assert.equal(result.featureCount, 2);
    assert.equal(result.sourceId, sourceId);
    assert.equal(result.exportSha256, record.sha256);
    assert.equal(result.supportingFiles.length, 3);
  } finally { await rm(root, { recursive: true }); }
});
test('rejects a modified export', async () => {
  const { root, record } = await packet();
  try {
    await writeFile(path.join(root, record.sourceFile), feature(0) + '\n');
    await assert.rejects(verifyAutomatedSource(record, root), /checksum/);
  } finally { await rm(root, { recursive: true }); }
});
test('rejects a source whose preparation was rejected', async () => {
  const { root, record } = await packet({ status: 'rejected' });
  try { await assert.rejects(verifyAutomatedSource(record, root), /Rejected source/); } finally { await rm(root, { recursive: true }); }
});
test('rejects an archive identity not present in the inventory', async () => {
  const { root, record } = await packet({ archiveSha256: 'f'.repeat(64) });
  try { await assert.rejects(verifyAutomatedSource(record, root), /Original source identity/); } finally { await rm(root, { recursive: true }); }
});
test('rejects a feature with foreign provenance method', async () => {
  const { root, record } = await packet({ features: [feature(0), feature(1, 'linework')] });
  try { await assert.rejects(verifyAutomatedSource(record, root), /provenance/); } finally { await rm(root, { recursive: true }); }
});
test('rejects a record whose scenario label differs from the inventory item', async () => {
  const { root, record } = await packet({ scenarioId: 'flood-100yr' });
  try { await assert.rejects(verifyAutomatedSource(record, root), /Original source identity/); } finally { await rm(root, { recursive: true }); }
});

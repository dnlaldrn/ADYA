import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSourceRecord } from '../../shared/hazard-contract.mjs';
import { reviewSource } from '../../server/hazards/registry.mjs';
import { buildHazardRecord } from '../../tools/hazards/noah-records.mjs';

const hash = c => c.repeat(64);
function input(scenario, hazard, classField = hazard === 'flood' ? 'Var' : 'HAZ', status = 'prepared') {
  const dir = `${hazard}/${scenario}/Batangas`, sourceId = `${scenario}-batangas`;
  return {
    item: { hazard, scenario, province: 'Batangas', status: 'extracted', inner: { path: 'x.zip', sha256: hash('d') }, dir, members: ['shp', 'shx', 'dbf', 'prj'].map(ext => ({ path: `${dir}/B.${ext}`, bytes: 1, sha256: hash('e') })) },
    report: { schemaVersion: 1, sourceId, status, reason: null, classField, layerMember: `${dir}/B.shp`, features: [], featureCount: 3, gdalVersion: '3.6.2', geosVersion: '3.11.1', exportSha256: hash('a') },
    evidence: { inventory: { id: 'noah-inventory', file: 'extracted/inventory.json', sha256: hash('b') }, report: { id: `noah-report-${sourceId}`, file: `prepared/${dir}/prepare-report.json`, sha256: hash('c') }, metadata: `noah-${hazard}-metadata`, readme: `noah-${hazard}-readme` },
    acquiredAt: '2026-10-28T03:03:17.000Z', sourceUrl: 'https://example.org/noah-downloads',
    coverage: { file: 'boundary/batangas.geojson', sha256: hash('9') },
  };
}

test('flood 25yr record follows the NOAH scenario and demo rules', () => {
  const record = buildHazardRecord(input('flood-25yr', 'flood'));
  validateSourceRecord(record);
  assert.equal(record.scenario.id, 'flood-25yr');
  assert.equal(record.scenario.meaning, '25-year rain return period');
  assert.equal(record.layerFamily, 'ph_fh_25yr');
  assert.deepEqual(record.classMapping.map(m => [m.values, m.displayClass, m.paletteKey, m.order]), [[{ Var: 1 }, 'Low', '1', 1], [{ Var: 2 }, 'Medium', '2', 2], [{ Var: 3 }, 'High', '3', 3]]);
  assert.equal(record.approval.reviewer, 'automated NOAH demo pipeline');
  assert.equal(record.approval.status, 'demo-verified');
  assert.equal(record.usage, 'demo');
  assert.equal(record.datasetDate, null);
  assert.equal(record.componentId, 'noah-flood-25yr-batangas');
  assert.equal(record.sourceFile, 'prepared/flood/flood-25yr/Batangas/features.geojsonl');
  assert.equal(record.geometryProcessing.schemaVersion, 2);
  assert.ok(record.limitations.includes('Geometry repaired automatically (GDAL MakeValid STRUCTURE); not independently reviewed.'));
});
test('landslide uses the detected class field', () => {
  const record = buildHazardRecord(input('landslide', 'landslide', 'LH'));
  assert.deepEqual(record.classMapping[2].values, { LH: 3 });
  assert.equal(record.layerFamily, 'ph_lh');
});
test('surge ssa4 meaning', () => {
  assert.equal(buildHazardRecord(input('ssa4', 'surge')).scenario.meaning, 'Storm Surge Advisory 4 (peak height more than 4 m)');
  assert.equal(buildHazardRecord(input('ssa1', 'surge')).scenario.meaning, 'Storm Surge Advisory 1 (peak height up to 2 m)');
});
test('rejected reports produce no record', () => {
  assert.equal(buildHazardRecord(input('ssa2', 'surge', 'HAZ', 'rejected')), null);
});
test('reviewSource approves a generated record with verified evidence', () => {
  const record = buildHazardRecord(input('flood-5yr', 'flood'));
  const evidence = ['noah-inventory', 'noah-report-flood-5yr-batangas', 'noah-flood-metadata', 'noah-flood-readme'].map(id => ({ id, verified: true, sha256: hash('f') }));
  assert.deepEqual(reviewSource(record, evidence).blockers, []);
});
import { buildBoundaryRecord } from '../../tools/hazards/noah-records.mjs';
test('boundary record is a demo boundary that clears review', () => {
  const record = buildBoundaryRecord({ file: 'boundary/batangas.geojson', sha256: hash('a'), evidence: { archive: 'hdx-boundary-archive', boundary: 'hdx-boundary-ph04010' }, acquiredAt: '2026-10-28T00:00:00.000Z', sourceUrl: 'https://data.humdata.org/dataset/cod-ab-phl' });
  assert.equal(record.kind, 'boundary');
  assert.equal(record.usage, 'demo');
  const evidence = ['hdx-boundary-archive', 'hdx-boundary-ph04010'].map(id => ({ id, verified: true, sha256: hash('f') }));
  assert.deepEqual(reviewSource(record, evidence).blockers, []);
});
test('NOAH records verify coverage, read blank areas as Very low and resolve overlaps to the higher level', () => {
  for (const [scenario, hazard] of [['flood-5yr', 'flood'], ['landslide', 'landslide'], ['ssa1', 'surge']]) {
    const record = buildHazardRecord(input(scenario, hazard, hazard === 'flood' ? 'Var' : hazard === 'landslide' ? 'LH' : 'HAZ'));
    assert.deepEqual(record.coverage, { file: 'boundary/batangas.geojson', sha256: hash('9'), crs: 'EPSG:4326', evidenceRefs: [`noah-${hazard}-metadata`] });
    assert.deepEqual(record.rules.noIntersectionClass, { classification: 'Very low', evidenceRefs: [`noah-${hazard}-metadata`] });
    assert.deepEqual(record.rules.overlapResolution, { priority: ['High', 'Medium', 'Low'], evidenceRefs: [`noah-${hazard}-metadata`] });
    assert.ok(!record.limitations.some(l => /coverage is unknown/i.test(l)));
    assert.ok(record.limitations.some(l => /Very low is not a guarantee of safety/.test(l)));
    assert.ok(record.limitations.some(l => /overlap.*higher level/i.test(l)));
  }
  assert.ok(buildHazardRecord(input('flood-5yr', 'flood')).limitations.some(l => /18 major river basins/.test(l)));
});

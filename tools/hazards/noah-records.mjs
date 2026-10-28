import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateSourceRecord } from '../../shared/hazard-contract.mjs';
import { layerFamilyFor } from '../../server/hazards/registry.mjs';
import { argumentsFrom, containedFile } from './files.mjs';
import { hashFile } from './geometry-research.mjs';

const meanings = {
  'flood-5yr': '5-year rain return period',
  'flood-25yr': '25-year rain return period',
  'flood-100yr': '100-year rain return period',
  landslide: 'Landslide susceptibility (merged NOAH landslide models)',
  ssa1: 'Storm Surge Advisory 1 (peak height up to 2 m)',
  ssa2: 'Storm Surge Advisory 2 (peak height up to 3 m)',
  ssa3: 'Storm Surge Advisory 3 (peak height up to 4 m)',
  ssa4: 'Storm Surge Advisory 4 (peak height more than 4 m)',
};
const classes = [['Low', 1], ['Medium', 2], ['High', 3]];
const source = sourceUrl => ({ publisher: 'DOST Project NOAH / UP NOAH', originalReference: sourceUrl, distributor: null, attribution: 'Hazard maps: DOST Project NOAH / UP NOAH (ODbL)' });
const limitations = [
  'Geometry repaired automatically (GDAL MakeValid STRUCTURE); not independently reviewed.',
  'Coverage is the Batangas boundary, from the NOAH metadata coverage statement; inside it, a point in no hazard polygon reads Very low.',
  'Very low is not a guarantee of safety: it means NOAH found no hazard zone at this point for this scenario.',
  'Where NOAH polygons of different levels overlap, the higher level is shown (High over Medium over Low).',
  'Publisher date, version and resolution are not documented in the download.',
];
const approval = reviewedAt => ({ status: 'demo-verified', reviewer: 'automated NOAH demo pipeline', reviewedAt });

export function buildHazardRecord({ item, report, evidence, acquiredAt, sourceUrl, coverage, reviewedAt = new Date().toISOString() }) {
  if (report.status !== 'prepared') return null;
  const { hazard, scenario } = item, sourceFile = `prepared/${item.dir}/features.geojsonl`;
  const docs = [evidence.metadata, evidence.readme];
  const record = {
    synthetic: false, usage: 'demo', kind: 'hazard', hazardId: hazard,
    componentId: `noah-${report.sourceId}`, datasetId: `noah-${hazard}-${scenario}`, datasetVersion: report.exportSha256,
    publisherVersion: null, datasetDate: null, importedAt: null, acquiredAt, source: source(sourceUrl),
    sourceFile, sha256: report.exportSha256, crs: 'EPSG:4326', resolution: null,
    // The archive folder (e.g. Flood/25yr) is the scenario evidence; family metadata text only describes one return period.
    scenario: { id: scenario, meaning: meanings[scenario], evidenceRef: evidence.inventory.id },
    layerFamily: layerFamilyFor(hazard, scenario), comparisonEvidence: [evidence.metadata], metadataDocuments: docs,
    reuseTerms: { redistributionAllowed: true, evidenceRefs: [evidence.metadata] }, approval: approval(reviewedAt),
    evidenceRefs: [evidence.inventory.id, evidence.report.id],
    // NOAH metadata states coverage (flood: entire Philippines; landslide: entire provinces; surge: entire coastal provinces).
    coverage: { file: coverage.file, sha256: coverage.sha256, crs: 'EPSG:4326', evidenceRefs: [evidence.metadata] }, nodata: null,
    nodataConventions: 'No nodata convention documented; inside coverage, a point in no hazard polygon reads Very low.',
    subtype: null, applicability: { status: 'unverified', evidenceRefs: [] },
    classMapping: classes.map(([displayClass, value]) => ({ values: { [report.classField]: value }, displayClass, order: value, paletteKey: String(value), evidenceRefs: [evidence.metadata] })),
    // User decision (2026-10-28): blank areas inside coverage read Very low; overlapping levels resolve to the more severe.
    rules: { noIntersectionClass: { classification: 'Very low', evidenceRefs: [evidence.metadata] }, overlapResolution: { priority: ['High', 'Medium', 'Low'], evidenceRefs: [evidence.metadata] }, nodataPrecedence: null },
    limitations: hazard === 'flood' ? [...limitations, 'Return period taken from the archive folder name; the family metadata text describes the 100-year map.', 'NOAH flood LiDAR detail covers 18 major river basins; elsewhere the flood map uses coarser elevation data.'] : limitations,
    geometryProcessing: {
      schemaVersion: 2, automated: true, method: 'structure', sourceId: report.sourceId, layerMember: report.layerMember,
      inventory: { file: evidence.inventory.file, sha256: evidence.inventory.sha256 }, prepareReport: { file: evidence.report.file, sha256: evidence.report.sha256 },
      archiveSha256: item.inner.sha256, members: item.members, exportSha256: report.exportSha256,
    },
  };
  return validateSourceRecord(record);
}

export function buildBoundaryRecord({ file, sha256, evidence, acquiredAt, sourceUrl, reviewedAt = new Date().toISOString() }) {
  return validateSourceRecord({
    synthetic: false, usage: 'demo', kind: 'boundary', hazardId: null, componentId: 'hdx-ph04010-batangas', datasetId: 'hdx-cod-ab-phl-adm2',
    datasetVersion: sha256, publisherVersion: null, datasetDate: null, importedAt: null, acquiredAt,
    source: { publisher: 'OCHA / Philippine Statistics Authority (HDX COD-AB)', originalReference: sourceUrl, distributor: 'Humanitarian Data Exchange', attribution: 'Boundaries: OCHA / PSA via HDX (CC BY-IGO)' },
    sourceFile: file, sha256, crs: 'EPSG:4326', resolution: null, scenario: null, layerFamily: null,
    comparisonEvidence: [], metadataDocuments: [evidence.archive], reuseTerms: { redistributionAllowed: true, evidenceRefs: [evidence.archive] },
    approval: approval(reviewedAt), evidenceRefs: [evidence.archive, evidence.boundary], coverage: null, nodata: null, nodataConventions: null,
    subtype: null, applicability: { status: 'unverified', evidenceRefs: [] }, classMapping: [],
    rules: { noIntersectionClass: null, overlapResolution: null, nodataPrecedence: null },
    limitations: ['Province boundary bounds the demo display only; it is not evaluated hazard coverage.'],
  });
}

async function main(args) {
  const root = path.resolve(args.root), out = path.resolve(args.out), at = new Date().toISOString();
  const ref = async relative => ({ path: relative, sha256: await hashFile(await containedFile(root, relative)) });
  const inventoryRel = 'extracted/inventory.json', inventory = JSON.parse(await readFile(path.join(root, inventoryRel), 'utf8'));
  const index = [{ id: 'noah-inventory', ...(await ref(inventoryRel)) }];
  for (const doc of inventory.documents) index.push({ id: `noah-${doc.family}-${doc.path.endsWith('.pdf') ? 'readme' : 'metadata'}`, ...(await ref(`extracted/${doc.path}`)) });
  const archiveRel = path.relative(root, path.resolve(args['boundary-archive'])).replaceAll('\\', '/'), boundaryRel = path.relative(root, path.resolve(args.boundary)).replaceAll('\\', '/');
  index.push({ id: 'hdx-boundary-archive', ...(await ref(archiveRel)) }, { id: 'hdx-boundary-ph04010', ...(await ref(boundaryRel)) });
  const records = [], skipped = [];
  const wanted = args.scenarios?.split(',');
  for (const item of inventory.items.filter(i => i.status === 'extracted' && (!wanted || wanted.includes(i.scenario)))) {
    const reportRel = `prepared/${item.dir}/prepare-report.json`, report = JSON.parse(await readFile(path.join(root, reportRel), 'utf8'));
    const reportRef = { id: `noah-report-${report.sourceId}`, ...(await ref(reportRel)) };
    index.push(reportRef);
    const evidence = { inventory: { id: 'noah-inventory', file: inventoryRel, sha256: index[0].sha256 }, report: { id: reportRef.id, file: reportRel, sha256: reportRef.sha256 }, metadata: `noah-${item.hazard}-metadata`, readme: `noah-${item.hazard}-readme` };
    const coverage = { file: boundaryRel, sha256: index.find(i => i.id === 'hdx-boundary-ph04010').sha256 };
    const record = buildHazardRecord({ item, report, evidence, acquiredAt: args['acquired-at'], sourceUrl: args['source-url'], coverage, reviewedAt: at });
    if (record) records.push(record); else skipped.push({ sourceId: report.sourceId, reason: report.reason });
  }
  records.push(buildBoundaryRecord({ file: boundaryRel, sha256: index.find(i => i.id === 'hdx-boundary-ph04010').sha256, evidence: { archive: 'hdx-boundary-archive', boundary: 'hdx-boundary-ph04010' }, acquiredAt: args['boundary-acquired-at'], sourceUrl: args['boundary-source-url'], reviewedAt: at }));
  await writeFile(path.join(root, 'evidence.json'), JSON.stringify(index, null, 2));
  await mkdir(out, { recursive: true });
  const paths = [];
  for (const record of records) { const file = path.join(out, `${record.componentId}.json`); await writeFile(file, JSON.stringify(record, null, 2)); paths.push(path.relative(process.cwd(), file).replaceAll('\\', '/')); }
  await writeFile(path.join(out, 'records.json'), JSON.stringify(paths, null, 2));
  console.log(JSON.stringify({ records: records.length, skipped }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(argumentsFrom(process.argv.slice(2))).catch(error => { console.error(error.message); process.exitCode = 1; });
}

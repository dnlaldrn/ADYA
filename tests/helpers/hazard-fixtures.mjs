export const ids = ['flood', 'landslide', 'surge'];
export const digest = 'a'.repeat(64);
export function syntheticSource(overrides = {}) {
  return {
    synthetic: true, kind: 'hazard', hazardId: 'flood', componentId: 'synthetic-component', datasetId: 'synthetic-dataset', datasetVersion: digest,
    publisherVersion: null, datasetDate: null, importedAt: '2026-10-04T00:00:00.000Z', acquiredAt: '2026-10-03T00:00:00.000Z',
    source: { publisher: 'Synthetic test publisher', originalReference: 'https://example.invalid/source', distributor: 'Synthetic test distributor', attribution: 'Synthetic tests only' },
    sourceFile: 'synthetic.geojson', sha256: digest, crs: 'EPSG:4326', resolution: null,
    scenario: { id: 'synthetic-scenario', meaning: 'Synthetic scenario for software tests only', evidenceRef: 'synthetic-document' },
    layerFamily: 'ph_fh_100yr', comparisonEvidence: ['synthetic-document'],
    metadataDocuments: ['synthetic-document'], reuseTerms: { redistributionAllowed: true, evidenceRefs: ['synthetic-document'] },
    approval: { status: 'approved', reviewer: 'Synthetic reviewer', reviewedAt: '2026-10-04T00:00:00.000Z' },
    evidenceRefs: ['synthetic-document'], coverage: { file: 'coverage.geojson', sha256: digest, crs: 'EPSG:4326', evidenceRefs: ['synthetic-document'] },
    nodata: null, nodataConventions: 'Synthetic test nodata convention', subtype: 'synthetic-subtype', applicability: { status: 'verified', evidenceRefs: ['synthetic-document'] },
    classMapping: [{ values: { code: 'A' }, displayClass: 'Synthetic A', order: 1, paletteKey: '1', evidenceRefs: ['synthetic-document'] }, { values: { code: 'B' }, displayClass: 'Synthetic B', order: 2, paletteKey: '2', evidenceRefs: ['synthetic-document'] }],
    rules: { noIntersectionClass: null, overlapResolution: null, nodataPrecedence: null }, limitations: ['Synthetic software fixture; not Batangas hazard evidence'], ...overrides,
  };
}
export function syntheticManifest(overrides = {}) {
  const source = syntheticSource();
  const product = { datasetId: source.datasetId, componentId: source.componentId, url: '/hazard-products/synthetic-release/synthetic-dataset/synthetic-component.pmtiles', sha256: digest, sourceLayer: 'hazards', minzoom: 0, maxzoom: 14, attribution: source.source.attribution, importedAt: source.importedAt, kind: 'hazard' };
  return { schemaVersion: 2, releaseId: 'synthetic-release', publishedAt: '2026-10-04T00:00:00.000Z', pilotBoundary: { datasetId: 'synthetic-boundary', datasetVersion: digest, source: source.source, product: { ...product, datasetId: 'synthetic-boundary', componentId:'boundary', kind: 'boundary', url: '/hazard-products/synthetic-release/synthetic-boundary/boundary.pmtiles' } }, hazards: ids.map(hazardId => {
    const record=syntheticSource({hazardId,componentId:`synthetic-${hazardId}-component`,layerFamily:hazardId==='flood'?'ph_fh_100yr':hazardId==='surge'?'ph_ssh_ssa4':'synthetic-landslide-family'});
    return {hazardId,defaultScenario:source.scenario.id,scenarios:[{hazardId,datasetId:source.datasetId,datasetVersion:digest,scenario:source.scenario,sourceRecords:[record],products:[{...product,componentId:record.componentId,url:`/hazard-products/synthetic-release/synthetic-dataset/${record.componentId}.pmtiles`}],legend:structuredClone(source.classMapping),limitations:source.limitations}]};
  }), updateWarning: null, ...overrides };
}
export function syntheticResult(overrides = {}) {
  const record = syntheticSource();
  return { hazardId: 'flood', state: 'available', reason: null, classification: 'Synthetic A', sourceClassifications: [], datasetId: record.datasetId, datasetVersion: digest, scenario: record.scenario, informationType: 'Modeled susceptibility', coverageStatus: 'supported_at_point', source: record.source, datasetDate: null, importedAt: record.importedAt, assessedAt: record.importedAt, resolution: null, limitations: record.limitations, ...overrides };
}
export function syntheticAssessment(overrides = {}) { return { point: { latitude: 0.5, longitude: 0.5 }, releaseId: 'synthetic-release', assessedAt: '2026-10-04T00:00:00.000Z', hazards: ids.map(hazardId => ({ hazardId, defaultScenario: 'synthetic-scenario', results: [syntheticResult({ hazardId })] })), ...overrides }; }
export const syntheticEvidence = [{ id: 'synthetic-document', verified: true, sha256: digest }];
// Adds a second flood scenario package with its own dataset, record and product.
export function withExtraScenario(manifest, id = 'synthetic-scenario-2') {
  const base = manifest.hazards[0].scenarios[0], scenario = { ...base.scenario, id, meaning: 'Second synthetic scenario' };
  const record = { ...structuredClone(base.sourceRecords[0]), componentId: `synthetic-flood-${id}`, datasetId: `synthetic-dataset-${id}`, scenario };
  const products = base.products.map(product => ({ ...product, datasetId: record.datasetId, componentId: record.componentId, url: `/hazard-products/${manifest.releaseId}/${record.datasetId}/${record.componentId}.pmtiles` }));
  manifest.hazards[0].scenarios.push({ ...structuredClone(base), datasetId: record.datasetId, scenario, sourceRecords: [record], products });
  return manifest;
}

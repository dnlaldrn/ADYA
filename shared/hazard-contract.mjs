import Ajv from 'ajv';
import schema from './hazard-contract.schema.json' with { type: 'json' };

export const hazardIds = Object.freeze(['flood', 'landslide', 'surge']);
export class ContractError extends Error { constructor(message) { super(message); this.name = 'ContractError'; } }
const ajv = new Ajv({ allErrors: true, strictNumbers: true, allowUnionTypes: true });
ajv.addSchema(schema);
const validators = Object.fromEntries(['record', 'manifest', 'assessment', 'request'].map(name => [name, ajv.compile({ $ref: `adya-hazards#/$defs/${name}` })]));
function validate(name, value) {
  if (!validators[name](value)) throw new ContractError(`Invalid ${name}: ${ajv.errorsText(validators[name].errors, { dataVar: name })}`);
  return value;
}
function threeHazards(hazards) {
  if (hazards.some((hazard, index) => hazard.hazardId !== hazardIds[index])) throw new ContractError('Expected ordered flood, landslide, surge results');
}
export function validateSourceRecord(value) {
  validate('record', value);
  if((value.approval.status==='demo-verified')!==(value.usage==='demo'))throw new ContractError('Demo verification requires explicit demo usage');
  const provenance=value.geometryProcessing;
  if(value.sourceFile.toLowerCase().endsWith('.geojsonl') && !provenance)throw new ContractError('Derived GeoJSONL requires verified geometry provenance');
  if(provenance) {
    if(value.kind!=='hazard' || !value.sourceFile.endsWith('.geojsonl') || value.sha256!==provenance.exportSha256)throw new ContractError('Derived geometry provenance/file checksum mismatch');
    const files=[value.sourceFile,provenance.layerMember,...['research','review','export','lineage'].map(k=>provenance[k].file),...provenance.members.map(m=>m.path)];
    if(files.some(f=>!f || /[:\\]/.test(f) || [...f].some(c=>c.charCodeAt(0)<32) || f.startsWith('/') || f.split('/').some(p=>!p || p==='.' || p==='..')))throw new ContractError('Unsafe geometry provenance path');
    const members=new Set(provenance.members.map(m=>m.path.toLowerCase()));
    if(members.size!==provenance.members.length || !provenance.layerMember.endsWith('.shp') || ['shp','shx','dbf','prj'].some(ext=>!members.has(provenance.layerMember.slice(0,-3).toLowerCase()+ext)))throw new ContractError('Incomplete original member inventory');
  }
  return value;
}
export function validateRequest(value) { return validate('request', value); }
export function validateManifest(value) {
  validate('manifest', value); threeHazards(value.hazards);
  for (const product of [...value.hazards.flatMap(hazard => hazard.products), value.pilotBoundary.product]) {
    if (!product.url.startsWith(`/hazard-products/${value.releaseId}/${product.datasetId}/`) || !product.url.endsWith('.pmtiles') || product.url.includes('..') || product.minzoom > product.maxzoom) throw new ContractError('Invalid immutable product reference');
  }
  for (const hazard of value.hazards) {
    if (hazard.sourceRecords.some(record => record.kind !== 'hazard' || record.hazardId !== hazard.hazardId || JSON.stringify(record.scenario)!==JSON.stringify(hazard.scenario))) throw new ContractError('Source record belongs to a different hazard or scenario');
    for (const product of hazard.products) {
      if (product.kind==='boundary' || !hazard.sourceRecords.some(record => record.datasetId===product.datasetId && (product.componentId===record.componentId || product.componentId===`${record.componentId}-${product.kind}`) && record.importedAt===product.importedAt && record.source.attribution===product.attribution)) throw new ContractError('Map product does not match its source record');
    }
    const mappings=hazard.sourceRecords.flatMap(record=>record.classMapping);
    const classes=new Map();
    for(const mapping of mappings) {
      const prior=classes.get(mapping.displayClass);
      if(prior&&(prior.paletteKey!==mapping.paletteKey||prior.order!==mapping.order))throw new ContractError('Conflicting display class palette/order requires reviewed reconciliation');
      classes.set(mapping.displayClass,mapping);
    }
    if (hazard.legend.some(entry=>!mappings.some(mapping=>JSON.stringify(mapping)===JSON.stringify(entry))) || mappings.some(mapping=>!hazard.legend.some(entry=>JSON.stringify(mapping)===JSON.stringify(entry)))) throw new ContractError('Legend does not match reviewed source mappings');
  }
  const products=[...value.hazards.flatMap(hazard=>hazard.products),value.pilotBoundary.product];
  if(new Set(products.map(product=>product.url)).size!==products.length)throw new ContractError('Duplicate immutable product reference');
  if(value.pilotBoundary.product.kind!=='boundary' || value.pilotBoundary.product.datasetId!==value.pilotBoundary.datasetId) throw new ContractError('Invalid boundary product');
  return value;
}
export function validateAssessment(value) {
  validate('assessment', value); threeHazards(value.hazards);
  for (const result of value.hazards) {
    if (result.assessedAt !== value.assessedAt || !Number.isFinite(Date.parse(result.assessedAt))) throw new ContractError('Invalid query timestamp');
    if (result.state !== 'available' && result.classification !== null) throw new ContractError('Unavailable classification must be null');
    const demoSourceMap = result.classificationBasis === 'demo_source_map';
    if (demoSourceMap && (value.usage !== 'demo' || result.state !== 'available' || result.coverageStatus !== 'unverified_at_point' || !result.sourceClassifications.length)) throw new ContractError('Source-map classification requires an explicit demo assessment with contributing features and unverified coverage');
    if (result.state === 'available' && (result.classification === null || result.reason !== null || (result.coverageStatus !== 'supported_at_point' && !demoSourceMap))) throw new ContractError('Available result requires documented supported classification');
  }
  return value;
}

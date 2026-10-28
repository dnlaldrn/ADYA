import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { reviewRecordFile,verifyReviewFiles } from './source-review.mjs';
import { argumentsFrom, sha256 } from './files.mjs';
import { matchClass } from '../../server/hazards/assess.mjs';
import { stageVector, iterateStagedVector,verifyStagedVector } from './vector-reader.mjs';
import { createPool } from '../../server/db/pool.mjs';
import { createStore } from '../../server/hazards/store.mjs';
import { hazardIds, packageKey } from '../../shared/hazard-contract.mjs';
const execute = promisify(execFile);
export async function runTool(command, args) { return execute(command, args, { maxBuffer: 64 * 1024 * 1024 }); }
function requireSingleFile(file) {
  if(!['.geojson','.json','.fgb','.geojsonl'].includes(path.extname(file).toLowerCase()))throw new Error('Only self-contained single-file formats are supported; multifile/archive formats require a reviewed member inventory');
}
// One package per (hazard, scenario id); every hazard needs one and each configured default must exist.
export function groupPackages(records, releaseId, defaults) {
  if (hazardIds.some(id => !records.some(record => record.hazardId === id))) throw new Error('All three hazard source pipelines required');
  const groups = new Map();
  for (const record of records) groups.set(packageKey(record), [...(groups.get(packageKey(record)) ?? []), record]);
  const packages = [...groups.values()].map(group => {
    if (!group.every(record => JSON.stringify(record.scenario) === JSON.stringify(group[0].scenario))) throw new Error('Package scenario reconciliation required');
    const { hazardId, scenario } = group[0];
    return { hazardId, datasetId: `${hazardId}-${scenario.id}-${releaseId}`, datasetVersion: sha256(JSON.stringify(group)), scenario, sourceRecords: group, products: [], legend: group.flatMap(record => record.classMapping), limitations: group.flatMap(record => record.limitations) };
  }).sort((a, b) => hazardIds.indexOf(a.hazardId) - hazardIds.indexOf(b.hazardId));
  for (const [hazardId, scenarioId] of Object.entries(defaults)) if (!packages.some(p => p.hazardId === hazardId && p.scenario.id === scenarioId)) throw new Error('Default scenario missing from imported scenarios');
  // A worst-case default is a reviewed choice; it is never inferred for a hazard with several scenarios.
  for (const hazardId of hazardIds) if (!defaults[hazardId] && packages.filter(p => p.hazardId === hazardId).length > 1) throw new Error(`Default scenario required for ${hazardId}`);
  return packages;
}
export async function importCandidate(options, { store, runTool: tool = runTool }) {
  if (Object.keys(options).some(key => !['releaseId', 'recordPaths', 'sourceRoot', 'outputRoot', 'defaultScenarios'].includes(key))) throw new Error('Importer is offline and accepts no resident location input');
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(options.releaseId)) throw new Error('Invalid release identifier');
  await mkdir(options.outputRoot, { recursive: true });
  const directory = await mkdtemp(path.join(options.outputRoot, `${options.releaseId}-`));
  const reportPath = path.join(directory, 'import-report.json');
  let client;
  let result = { releaseId: options.releaseId, componentIds: [], boundaryId: null, importedAt: new Date().toISOString(), status: 'quarantined', reportPath };
  try {
    const reviewed=[];
    for(const file of options.recordPaths)reviewed.push(await reviewRecordFile(file,options.sourceRoot));
    const blocked = reviewed.flatMap(item => item.blockers);
    if (blocked.length) throw new Error(blocked.join('; '));
    for(const {record} of reviewed)for(const file of [record.sourceFile,record.coverage?.file,record.nodata?.file].filter(Boolean))requireSingleFile(file);
    const boundary = reviewed.filter(item => item.record.kind === 'boundary');
    if (boundary.length !== 1) throw new Error('One verified administrative boundary required');
    const components = reviewed.filter(item => item.record.kind === 'hazard');
    groupPackages(components.map(item => item.record), options.releaseId, options.defaultScenarios ?? {});
    const imported = [];
    for (let index = 0; index < reviewed.length; index++) {
      const record = { ...reviewed[index].record, importedAt: result.importedAt };
      const staging={sourceRoot:options.sourceRoot,directory:path.join(directory,String(index)),record,runTool:tool,derivedInventory:reviewed[index].derivedInventory};
      const features = await stageVector({ file: record.sourceFile, sha256: record.sha256, crs: record.crs }, staging);
      if (record.kind === 'hazard')for await(const feature of iterateStagedVector(features))if(!matchClass(feature.properties,record.classMapping))throw Error('Unsupported original source classification');
      const coverage = record.kind === 'hazard' && record.coverage ? await stageVector(record.coverage,staging) : null;
      const nodata = record.nodata ? await stageVector(record.nodata,staging) : null;
      imported.push({ record, features, coverage, nodata });
    }
    const packages = groupPackages(imported.filter(item => item.record.kind === 'hazard').map(item => item.record), options.releaseId, options.defaultScenarios ?? {});
    const boundaryRecord = imported.find(item => item.record.kind === 'boundary').record;
    const context = { releaseId: options.releaseId, boundaryId: boundaryRecord.componentId, hazardPackages: packages, defaultScenarios: options.defaultScenarios ?? {}, boundaryRecord, synthetic: imported.some(item => item.record.synthetic) };
    if(imported.some(item=>item.record.usage==='demo'))context.demo=true;
    client = await store.pool.connect();
    await client.query('BEGIN');
    await client.query("INSERT INTO hazard_releases(release_id,status,context) VALUES($1,'candidate',$2)", [options.releaseId, context]);
    for (const item of imported) {
      const { record } = item;
      if (record.kind === 'boundary') {
        const geometry = { type: 'MultiPolygon', coordinates: [] };
        for await(const feature of iterateStagedVector(item.features))geometry.coordinates.push(...(feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates));
        await client.query('INSERT INTO pilot_boundaries(boundary_id,record,geom) VALUES($1,$2,ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($3),4326)))', [record.componentId, record, JSON.stringify(geometry)]);
      } else {
        await client.query('INSERT INTO source_components(component_id,record) VALUES($1,$2)', [record.componentId, record]);
        await client.query('INSERT INTO release_components(release_id,component_id) VALUES($1,$2)', [options.releaseId, record.componentId]);
        for (const [table, features] of [['hazard_features', item.features], ['coverage_areas', item.coverage], ['nodata_areas', item.nodata]]) {
          if(!features)continue;let index=0;
          for await (const feature of iterateStagedVector(features)) {
            const values = [record.componentId, String(feature.id ?? index++), JSON.stringify(feature.geometry)];
            if (table === 'hazard_features') { values.push(feature.properties); await client.query('INSERT INTO hazard_features(component_id,feature_id,geom,attributes) VALUES($1,$2,ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($3),4326)),$4)', values); }
            else await client.query(`INSERT INTO ${table}(component_id,feature_id,geom) VALUES($1,$2,ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($3),4326)))`, values);
          }
        }
      }
    }
    for(const review of reviewed)await verifyReviewFiles(review.supportingFiles);
    for(const item of imported)for(const vector of [item.features,item.coverage,item.nodata].filter(Boolean))await verifyStagedVector(vector);
    await client.query("UPDATE hazard_releases SET status='accepted' WHERE release_id=$1", [options.releaseId]);
    await client.query('COMMIT');
    result = { ...result, status: 'accepted', componentIds: components.map(item => item.record.componentId), boundaryId: boundaryRecord.componentId };
  } catch (error) {
    if (client) await client.query('ROLLBACK');
    result.blockers = [error.message];
  } finally { client?.release(); }
  await writeFile(reportPath, JSON.stringify(result, null, 2));
  if (store.pool) await store.pool.query('INSERT INTO import_runs(release_id,status,diagnostic) VALUES($1,$2,$3)', [options.releaseId, result.status, { blockers: result.blockers ?? [], reportPath }]);
  return result;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let pool;
  try {
    const args = argumentsFrom(process.argv.slice(2));
    if (Object.keys(args).some(key => !['release', 'records', 'source-root', 'output-root', 'defaults'].includes(key))) throw new Error('Unsupported offline argument');
    pool = createPool();
    const result = await importCandidate({ releaseId: args.release, recordPaths: JSON.parse(await readFile(args.records, 'utf8')), sourceRoot: args['source-root'], outputRoot: args['output-root'], defaultScenarios: Object.fromEntries((args.defaults ?? '').split(',').filter(Boolean).map(pair => pair.split('='))) }, { store: createStore(pool) });
    console.log(JSON.stringify(result)); if (result.status !== 'accepted') process.exitCode = 1;
  } catch { console.error('Offline import failed; no release published.'); process.exitCode = 1; }
  finally { await pool?.end(); }
}

import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runTool } from './import-release.mjs';
import { argumentsFrom, sha256 } from './files.mjs';
import { createPool } from '../../server/db/pool.mjs';
import { createStore } from '../../server/hazards/store.mjs';
import { inspectMapPolicy, displayFeatures } from './map-policy.mjs';
export async function buildProducts(candidate, { store, runTool: tool = runTool, outputRoot, displayConfig }) {
  const context = await store.getReleaseContext(candidate.releaseId, ['accepted']);
  if (!context) throw new Error('An accepted immutable import is required');
  if (!displayConfig) throw new Error('Reviewed display configuration is required');
  const mapPolicy=await inspectMapPolicy({store,context,displayConfig});if(mapPolicy.blockers.length)throw Error(mapPolicy.blockers.join('; '));
  await mkdir(outputRoot, { recursive: true });
  const directory = await mkdtemp(path.join(outputRoot, `${candidate.releaseId}-products-`));
  const packages = structuredClone(context.hazardPackages);
  const products = [];
  async function archive(record, kind, features) {
    const settings = displayConfig[record.componentId];
    if (!settings?.reviewer || !settings.rationale || !Number.isInteger(settings.minzoom) || !Number.isInteger(settings.maxzoom) || settings.minzoom < 0 || settings.maxzoom < settings.minzoom || settings.maxzoom > 24) throw new Error('Reviewed display zoom limits and rationale required');
    const componentId = `${record.componentId}-${kind}`;
    const folder = path.join(directory, record.datasetId); await mkdir(folder, { recursive: true });
    const input = path.join(folder, `${componentId}.geojsonl`);
    const file = path.join(folder, `${componentId}.pmtiles`);
    await writeFile(input, features.map(feature => JSON.stringify(feature)).join('\n'));
    await tool('tippecanoe', ['--output', file, '--layer', kind, '--minimum-zoom', String(settings.minzoom), '--maximum-zoom', String(settings.maxzoom), '--buffer', '0', '--no-feature-limit', '--no-tile-size-limit', '--no-line-simplification', input]);
    const bytes = await readFile(file);
    if (bytes.subarray(0, 7).toString() !== 'PMTiles' || bytes[7] !== 3) throw new Error('Invalid PMTiles archive');
    const product = { datasetId: record.datasetId, componentId, url: `/hazard-products/${candidate.releaseId}/${record.datasetId}/${componentId}.pmtiles`, sha256: sha256(bytes), sourceLayer: kind, minzoom: settings.minzoom, maxzoom: settings.maxzoom, attribution: record.source.attribution, importedAt: record.importedAt, kind };
    products.push(product); return product;
  }
  for (const hazardPackage of packages) {
    hazardPackage.products = [];
    for (const record of hazardPackage.sourceRecords) {
      for (const [kind, table] of [['hazard', 'hazard_features'], ['coverage', 'coverage_areas'], ['nodata', 'nodata_areas']]) {
        void table;
        if(kind==='coverage' && !record.coverage && context.demo || kind==='nodata' && !record.nodata)continue;
        const features=await displayFeatures({store,context,record,kind,policy:mapPolicy});
        if(!features.length)continue;
        hazardPackage.products.push(await archive(record, kind, features));
      }
    }
  }
  const { rows } = await store.pool.query('SELECT ST_AsGeoJSON(geom)::jsonb AS geometry FROM pilot_boundaries WHERE boundary_id=$1', [context.boundaryId]);
  if (!rows.length) throw new Error('Verified boundary unavailable');
  const boundaryProduct = await archive(context.boundaryRecord, 'boundary', [{ type: 'Feature', geometry: rows[0].geometry, properties: { componentId: context.boundaryId } }]);
  const report = { mapPolicy, geometryProvenance: packages.flatMap(h=>h.sourceRecords.filter(r=>r.geometryProcessing).map(r=>({componentId:r.componentId,...r.geometryProcessing}))), usage:context.demo?'demo':'release', releaseId: candidate.releaseId, directory, products, hazardPackages: packages, boundaryProduct, displayConfig, generatedAt: new Date().toISOString(), validated: false };
  await writeFile(path.join(directory, 'products.json'), JSON.stringify(report, null, 2));
  return report;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let pool;
  try {
    const args = argumentsFrom(process.argv.slice(2)); pool = createPool();
    const report = await buildProducts({ releaseId: args.release }, { store: createStore(pool), outputRoot: args['output-root'], displayConfig: JSON.parse(await readFile(args['display-config'], 'utf8')) });
    console.log(JSON.stringify({ releaseId: report.releaseId, directory: report.directory, validated: false }));
  } catch { console.error('Map products failed; current release is unchanged.'); process.exitCode = 1; }
  finally { await pool?.end(); }
}

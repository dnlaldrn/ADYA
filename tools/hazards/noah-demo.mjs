// Builds an isolated private NOAH demo: own schema, import, map products, automated validation and runtime file.
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { argumentsFrom } from './files.mjs';
import { hashFile } from './geometry-research.mjs';
import { importCandidate } from './import-release.mjs';
import { buildProducts } from './build-products.mjs';
import { validateDemo } from './validate-demo.mjs';
import { createStore } from '../../server/hazards/store.mjs';

const args = argumentsFrom(process.argv.slice(2));
for (const key of ['release', 'records', 'source-root', 'output-root', 'cases', 'defaults']) if (!args[key]) throw new Error(`--${key} is required`);
// Relative paths so the runtime resolves both in the importer container (/workspace) and on the host repo root.
if ([args['source-root'], args['output-root']].some(p => path.isAbsolute(p))) throw new Error('Use repository-relative paths');
const defaultScenarios = Object.fromEntries(args.defaults.split(',').map(pair => pair.split('=')));
// --schema reuses an earlier accepted import (skips the slow import step).
const schema = args.schema ?? `adya_demo_${randomBytes(8).toString('hex')}`;
if (!/^adya_demo_[a-f0-9]{16}$/.test(schema)) throw new Error('Invalid demo schema name');
const admin = new pg.Pool({ connectionString: process.env.IMPORT_DATABASE_URL });
let pool, created = false, accepted = Boolean(args.schema);
try {
  if (!args.schema) {
    await admin.query(`CREATE SCHEMA ${schema}`);
    created = true;
  }
  // Logged first so a later failure can be resumed with --schema.
  console.log(JSON.stringify({ step: 'schema', schema, created }));
  pool = new pg.Pool({ connectionString: process.env.IMPORT_DATABASE_URL, options: `-c search_path=${schema},public` });
  const store = createStore(pool);
  if (!args.schema) {
    await pool.query(await readFile(new URL('../../server/db/migrations/001-hazard-releases.sql', import.meta.url), 'utf8'));
    const imported = await importCandidate({ releaseId: args.release, recordPaths: JSON.parse(await readFile(args.records, 'utf8')), sourceRoot: args['source-root'], outputRoot: path.join(args['output-root'], 'imports'), defaultScenarios }, { store });
    console.log(JSON.stringify({ step: 'import', status: imported.status, blockers: imported.blockers ?? [] }));
    if (imported.status !== 'accepted') throw new Error('Import was not accepted');
    accepted = true;
  }
  const context = await store.getReleaseContext(args.release, ['accepted']);
  const display = { reviewer: 'automated NOAH demo pipeline', rationale: 'Demo display zoom 8-13 (overzoomed beyond 13); assessment uses source-resolution PostGIS geometry.', minzoom: 8, maxzoom: 13 };
  const displayConfig = Object.fromEntries([...context.hazardPackages.flatMap(p => p.sourceRecords), context.boundaryRecord].map(r => [r.componentId, display]));
  const productReport = await buildProducts({ releaseId: args.release }, { store, outputRoot: path.join(args['output-root'], 'products'), displayConfig });
  console.log(JSON.stringify({ step: 'products', count: productReport.products.length, directory: productReport.directory }));
  const cases = JSON.parse(await readFile(args.cases, 'utf8'));
  const artifactReader = product => readFile(path.join(productReport.directory, product.datasetId, `${product.componentId}.pmtiles`));
  const validation = await validateDemo(args.release, { store, productReport, artifactReader, cases });
  const out = path.join(args['output-root'], args.release);
  await mkdir(out, { recursive: true });
  const validationReportPath = path.join(out, 'validation.json'), productReportPath = path.join(productReport.directory, 'products.json');
  await writeFile(validationReportPath, JSON.stringify(validation, null, 2));
  console.log(JSON.stringify({ step: 'validation', passed: validation.passed, blockers: validation.blockers.slice(0, 20), cases: validation.caseResults.length }));
  // The local demo server reads with the read-only API role, confined to this schema by search_path.
  await admin.query(`GRANT USAGE ON SCHEMA ${schema} TO adya_api; GRANT SELECT ON ALL TABLES IN SCHEMA ${schema} TO adya_api`);
  const connectionFile = path.join(out, 'connection.private.json');
  await writeFile(connectionFile, JSON.stringify({ user: 'adya_api', password: process.env.API_DATABASE_PASSWORD, host: '127.0.0.1', port: 5433, database: 'adya' }));
  const runtime = { schema, releaseId: args.release, sourceRoot: args['source-root'], connectionFile, validationReportPath, validationReportSha256: await hashFile(validationReportPath), productReportPath, productReportSha256: await hashFile(productReportPath) };
  await writeFile(path.join(out, 'runtime.private.json'), JSON.stringify(runtime, null, 2));
  console.log(JSON.stringify({ step: 'runtime', path: path.join(out, 'runtime.private.json'), schema }));
  if (!validation.passed) process.exitCode = 1;
} catch (error) {
  console.error(`NOAH demo build failed: ${error.message}`);
  process.exitCode = 1;
  // An accepted import is kept for --schema resume; a schema this run created without one is dropped.
  if (created && !accepted) {
    await pool?.end();
    pool = null;
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    console.error(`Dropped unaccepted schema ${schema}`);
  }
} finally {
  await pool?.end();
  await admin.end();
}

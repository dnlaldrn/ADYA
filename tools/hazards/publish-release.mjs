import { readFile, mkdir, copyFile, mkdtemp, rename, rm, lstat } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPool } from '../../server/db/pool.mjs';
import { createStore } from '../../server/hazards/store.mjs';
import { publishCandidate } from '../../server/hazards/releases.mjs';
import { flatScenarios } from '../../shared/hazard-contract.mjs';
import { argumentsFrom, containedFile, sha256 } from './files.mjs';
export async function finalizeArtifacts(manifest, { directory, publishedRoot }) {
  const identity = /^(?!.*\.\.)[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
  const products = [...flatScenarios(manifest.hazards).flatMap(h => h.products), manifest.pilotBoundary.product];
  if (!identity.test(manifest.releaseId) || products.some(p => !identity.test(p.datasetId) || !identity.test(p.componentId))) throw new Error('Invalid immutable identity');
  const root = path.resolve(publishedRoot);
  await mkdir(root, { recursive: true });
  const target = path.join(root, manifest.releaseId);
  const relative = product => `${product.datasetId}/${product.componentId}.pmtiles`;
  let exists = false;
  try { exists = (await lstat(target)).isDirectory(); if (!exists) throw new Error('Invalid publication target'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (exists) {
    // A DB commit failure can leave a complete immutable archive directory. Retry only identical bytes.
    for (const product of products) {
      const original = await readFile(await containedFile(directory, relative(product)));
      const published = await readFile(await containedFile(target, relative(product)));
      if (sha256(original) !== product.sha256 || sha256(published)!==product.sha256) throw new Error('Existing immutable artifact hash differs');
    }
    return;
  }
  const staging = await mkdtemp(path.join(path.dirname(root), '.adya-stage-'));
  const resolved = path.resolve(staging);
  if (path.dirname(resolved) !== path.dirname(root) || !path.basename(resolved).startsWith('.adya-stage-')) throw new Error('Invalid staging cleanup target');
  try {
    for (const product of products) {
      const destination = path.join(staging, relative(product));
      await mkdir(path.dirname(destination), { recursive: true });
      await copyFile(await containedFile(directory, relative(product)), destination, constants.COPYFILE_EXCL);
      if(sha256(await readFile(destination))!==product.sha256)throw new Error('Staged artifact hash differs from validated bytes');
    }
    await rename(staging, target);
  } finally {
    await rm(resolved, { recursive: true, force: true });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let pool;
  try {
    const args = argumentsFrom(process.argv.slice(2));
    const report = JSON.parse(await readFile(args['validation-report'], 'utf8'));
    const productReport = JSON.parse(await readFile(args['product-report'], 'utf8'));
    pool = createPool();
    const relative = product => `${product.datasetId}/${product.componentId}.pmtiles`;
    await publishCandidate(args.release, { store: createStore(pool), validationReport: report, artifactReader: async product => readFile(await containedFile(productReport.directory, relative(product))), finalizeArtifacts: manifest => finalizeArtifacts(manifest, { directory: productReport.directory, publishedRoot: args['published-root'] }) });
    console.log('Validated immutable release published.');
  } catch { console.error('Publication rejected or failed; last accepted current release preserved. Inspect source and validation reports.'); process.exitCode = 1; }
  finally { await pool?.end(); }
}

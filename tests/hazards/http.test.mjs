import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../../server/http/app.mjs';
import { syntheticManifest, syntheticAssessment } from '../helpers/hazard-fixtures.mjs';
export async function withServer(deps, run) {
  const server = createApp(deps); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { return await run(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}
test('HTTP exposes current release and validates coordinate body without fallback', async () => {
  let assessed;
  await withServer({ store: { getCurrentRelease: async () => syntheticManifest() }, assessPoint: async request => { assessed = request; return syntheticAssessment(); } }, async base => {
    assert.equal((await fetch(`${base}/api/hazard-releases/current`)).status, 200);
    const input = { latitude: 0.5, longitude: 0.5, releaseId: 'synthetic-release' };
    const response = await fetch(`${base}/api/assessments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store'); assert.deepEqual(assessed, input);
    for (const body of [{ ...input, latitude: '14' }, { ...input, longitude: 181 }, { latitude: 1, longitude: 1 }, null]) assert.equal((await fetch(`${base}/api/assessments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status, 400);
    assert.equal((await fetch(`${base}/api/assessments?latitude=0.5&longitude=0.5`, { method: 'POST' })).status, 400);
  });
});
test('no current release is explicit retryable unavailable, never seeded', async () => {
  await withServer({ store: { getCurrentRelease: async () => null } }, async base => {
    const response = await fetch(`${base}/api/hazard-releases/current`); assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'release_unavailable');
  });
});

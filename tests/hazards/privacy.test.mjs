import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLogger } from '../../server/http/logging.mjs';
import { createApp } from '../../server/http/app.mjs';
test('diagnostic allowlist excludes coordinates, addresses and exception bodies', () => {
  const entries = [];
  const logger = createLogger(entry => entries.push(entry));
  logger.event('query_failed', { releaseId: 'r', componentId: 'c', latitude: 13.87654321, longitude: 121.87654321, address: 'Distinctive resident address', body: 'private', error: new Error('coordinates 13.87654321') });
  assert.deepEqual(entries, [{ event: 'query_failed', releaseId: 'r', componentId: 'c' }]);
});
test('HTTP errors never serialize submitted resident location or internal exception', async () => {
  const entries = [];
  const server = createApp({ store: { getCurrentRelease: async () => null }, logger: createLogger(entry => entries.push(entry)), assessPoint: async () => { throw new Error('13.87654321 hidden address'); } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/assessments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ latitude: 13.87654321, longitude: 121.87654321, releaseId: 'r' }) });
    assert.equal(response.status, 503); assert.doesNotMatch(await response.text(), /13\.87654321|hidden address/);
    assert.doesNotMatch(JSON.stringify(entries), /13\.87654321|121\.87654321|hidden address/);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

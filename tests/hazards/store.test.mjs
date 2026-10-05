import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../server/hazards/store.mjs';
test('store parameterizes lon/lat and keeps component queries scoped to release', async () => {
  const calls = [];
  const store = createStore({ async query(sql, values) { calls.push({ sql, values }); return { rows: [] }; } });
  assert.equal(await store.getPublishedRelease('missing'), null);
  await assert.rejects(store.isEligible({ latitude: 12, longitude: 123 }, 'boundary'), /boundary/i);
  assert.deepEqual(calls[1].values, ['boundary', 123, 12]);
  const matches = await store.queryComponent({ latitude: 12, longitude: 123 }, 'release', 'component');
  assert.deepEqual(matches, { coverage: false, nodata: false, features: [] });
  assert.ok(calls.slice(2).every(call => call.values[0] === 'release' && call.values[1] === 'component'));
});

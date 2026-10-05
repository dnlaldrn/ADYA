import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProducts } from '../../tools/hazards/build-products.mjs';
test('product creation requires accepted import and reviewed display configuration', async () => {
  await assert.rejects(() => buildProducts({ releaseId: 'missing' }, { store: { getReleaseContext: async () => null } }), /accepted/);
  await assert.rejects(() => buildProducts({ releaseId: 'candidate' }, { store: { getReleaseContext: async () => ({}) } }), /display/);
});

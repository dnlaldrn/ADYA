import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertReviewedCrs } from '../../tools/hazards/crs.mjs';

function tool(actualCode, expectedCode) {
  return async (command, args) => {
    assert.equal(command, 'gdalsrsinfo');
    return { stdout: args[1] === 'wkt' ? (args[2] === 'source' ? 'datum WKT' : 'ensemble WKT') : (args[2] === 'source' ? actualCode : expectedCode) };
  };
}
test('different WKT descriptions require a unique full-confidence matching EPSG identification', async () => {
  await assertReviewedCrs('source', 'reviewed', tool('\nEPSG:4326\n', 'EPSG:4326'));
});
for (const [name, actual, expected] of [
  ['different CRS', 'EPSG:3857', 'EPSG:4326'],
  ['low confidence', 'Confidence in this match: 70 %\nEPSG:4326', 'EPSG:4326'],
  ['ambiguous', 'EPSG:4326\nEPSG:4979', 'EPSG:4326'],
  ['unidentified', 'EPSG:-1', 'EPSG:-1'],
  ['missing', '', 'EPSG:4326'],
  ['unverified declaration', 'EPSG:4326', 'Confidence in this match: 70 %\nEPSG:4326'],
]) test(`CRS reconciliation rejects ${name}`, async () => {
  await assert.rejects(assertReviewedCrs('source', 'reviewed', tool(actual, expected)), /CRS/);
});
test('identical reviewed custom WKT remains supported without an EPSG lookup', async () => {
  let calls = 0;
  await assertReviewedCrs('source', 'reviewed', async (_command, args) => {
    assert.equal(args[1], 'wkt'); calls++;
    return { stdout: calls === 1 ? 'CUSTOM [ WKT ]' : 'CUSTOM[WKT]' };
  });
  assert.equal(calls, 2);
});

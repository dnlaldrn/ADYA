import test from 'node:test';
import assert from 'node:assert/strict';
import { groupFacilities, spiderOffsets } from '../../src/resident/facilityClusters.js';

const point = (id, x, y) => ({ id, coordinates: [x, y] });
const project = ([x, y]) => ({ x, y });
test('nearby facilities group at low zoom and separate at high zoom', () => {
  const facilities = [point('a', 0, 0), point('b', 20, 0), point('c', 100, 100)];
  assert.deepEqual(groupFacilities(facilities, project, 10).map(g => g.length), [2, 1]);
  assert.deepEqual(groupFacilities(facilities, project, 16).map(g => g.length), [1, 1, 1]);
});
test('coincident facilities stay grouped at every zoom', () => {
  const facilities = [point('a', 0, 0), point('b', 0, 0)];
  assert.equal(groupFacilities(facilities, project, 22)[0].length, 2);
  assert.deepEqual(groupFacilities([], project, 10), []);
});
test('spread positions stay distinct and leave room for 32px markers', () => {
  const offsets = spiderOffsets(30);
  assert.equal(offsets.length, 30);
  for (let i = 0; i < offsets.length; i++) for (let j = i + 1; j < offsets.length; j++) {
    assert.ok(Math.hypot(offsets[i][0] - offsets[j][0], offsets[i][1] - offsets[j][1]) >= 32);
  }
});

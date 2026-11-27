import test from 'node:test';
import assert from 'node:assert/strict';
import { facilityReply } from '../../src/resident/facilityScout.js';

const hospital = (id, distanceKm, category = 'Hospital') => ({ id: `node/${id}`, name: `Facility ${id}`, badge: 'H', category, distanceKm });
const state = { status: 'available', facilities: [hospital(1, 1.5), hospital(2, 0.1, 'Clinic'), hospital(3, 0.7)] };
test('nearest hospital uses hospital records, sorted by distance, not a closer clinic', () => {
  const answer = facilityReply('Where is the nearest hospital based on my location?', state);
  assert.deepEqual(answer.facilities.map(f => f.id), ['node/3']);
  assert.match(answer.text, /selected pin/);
  assert.match(answer.text, /straight-line/);
  assert.match(answer.text, /2 km/);
});
test('recognizes Filipino, plural facilities, police, fire, schools and LGU', () => {
  assert.equal(facilityReply('Saan ang pinakamalapit na ospital?', state, 'fil').facilities[0].id, 'node/3');
  for (const [word, badge] of [['police station', 'P'], ['fire station', 'F'], ['school', 'S'], ['barangay hall', 'G']]) {
    const result = facilityReply(`Where is the nearest ${word}?`, { status: 'available', facilities: [{ ...hospital(4, 0.2), badge }] });
    assert.equal(result.facilities[0].badge, badge);
  }
  assert.equal(facilityReply('Show nearby facilities', state).facilities.length, 3);
});
test('loading, failed and empty lookups never invent a facility', () => {
  assert.match(facilityReply('Nearest hospital?', { status: 'loading' }).text, /loading/);
  assert.match(facilityReply('Nearest hospital?', { status: 'error' }).text, /unavailable/);
  const empty = facilityReply('Nearest hospital?', { status: 'empty', facilities: [] });
  assert.deepEqual(empty.facilities, []);
  assert.match(empty.text, /does not mean/);
});
test('saved answers retain date and do not claim live availability or routes', () => {
  const result = facilityReply('Which hospital is open now near me?', { ...state, savedAt: '2026-11-27T00:00:00Z' });
  assert.match(result.text, /Saved records from/);
  assert.match(result.text, /cannot confirm opening hours/);
});
test('unrelated weather and medical questions keep their own answer paths', () => {
  for (const message of ['Will it rain?', 'What causes flooding?', 'How do hospitals treat a fever?']) assert.equal(facilityReply(message, state), null);
});

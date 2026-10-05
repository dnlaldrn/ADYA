import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getZoomContext, getAutomaticLayers, initialLayers, setHazardLayer } from '../src/resident/assessment.js';
import { getDemoCandidates, demoLocation, hazards } from '../src/resident/demo/fixtures.js';

test('zoom changes map detail without imposing camera tilt', () => {
  assert.equal(getZoomContext(8).level, 'regional');
  assert.equal(getZoomContext(13).level, 'local');
  assert.equal(getZoomContext(16).level, 'detailed');
  assert.equal(getZoomContext(16).showBuildings, true);
  assert.equal(getZoomContext(13).showBuildings, false);
  assert.equal(getZoomContext(16).pitch, 0);
});

test('hazard fills are exclusive and manual choices survive zoom', () => {
  const selected = setHazardLayer(initialLayers, 'landslide', true);
  getZoomContext(17);
  assert.equal(selected.landslide, true);
  assert.equal(selected.flood, false);
  assert.equal(selected.rivers, true);
  assert.equal(setHazardLayer(selected, 'landslide', false).landslide, false);
});

test('automatic emphasis respects disconnected forecast and available local susceptibility', () => {
  assert.equal(getAutomaticLayers(8, initialLayers).forecast, false);
  assert.equal(getAutomaticLayers(8, initialLayers).flood, false);
  assert.equal(getAutomaticLayers(13, initialLayers, { flood: true }).flood, true);
  assert.equal(getAutomaticLayers(16, initialLayers).roads, true);
});

test('demo search returns distinguishable candidates and no invented result', () => {
  assert.equal(getDemoCandidates('Diliman')[0].label, demoLocation.label);
  assert.equal(getDemoCandidates('QUEZON').length, 2);
  assert.equal(getDemoCandidates('London').length, 0);
  assert.equal(getDemoCandidates('  ').length, 0);
});

test('all three hazards are present and missing coverage stays unavailable', () => {
  assert.deepEqual(hazards.map(h => h.id), ['flood', 'landslide', 'surge']);
  assert.equal(hazards[2].state, 'unavailable');
  assert.equal(hazards[2].classification, 'Unavailable');
  for (const hazard of hazards) assert.equal(hazard.sample, true);
});

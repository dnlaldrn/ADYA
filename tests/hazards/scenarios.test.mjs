import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickScenario } from '../../shared/hazard-contract.mjs';
const result = id => ({ hazardId: 'flood', scenario: { id } });
test('pickScenario falls back to the default for unknown or absent ids', () => {
  const entry = { hazardId: 'flood', defaultScenario: 'flood-5yr', results: [result('flood-5yr'), result('flood-100yr')] };
  assert.equal(pickScenario(entry, 'flood-100yr').scenario.id, 'flood-100yr');
  assert.equal(pickScenario(entry).scenario.id, 'flood-5yr');
  assert.equal(pickScenario(entry, 'flood-9yr').scenario.id, 'flood-5yr');
});

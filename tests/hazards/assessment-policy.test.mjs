import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveComponent, assessReleasePoint } from '../../server/hazards/assess.mjs';
import { syntheticSource, syntheticManifest } from '../helpers/hazard-fixtures.mjs';
const feature = code => ({ feature_id: code, attributes: { code, originalOtherField: 42 } });
const matches = (overrides = {}) => ({ coverage: true, nodata: false, features: [feature('A')], ...overrides });
test('coverage and absence semantics are independent of colored intersections', () => {
  assert.equal(resolveComponent(matches({ coverage: false }), syntheticSource()).reason, 'coverage_unverified');
  assert.equal(resolveComponent(matches({ features: [] }), syntheticSource()).reason, 'absence_semantics_unverified');
  const record = syntheticSource(); record.rules.noIntersectionClass = { classification: 'little to none', evidenceRefs: ['synthetic-document'] };
  assert.equal(resolveComponent(matches({ features: [] }), record).classification, 'little to none');
});
test('nodata and conflicting original classes require documented rules', () => {
  assert.equal(resolveComponent(matches({ nodata: true }), syntheticSource()).reason, 'ambiguous_overlap');
  assert.equal(resolveComponent(matches({ nodata: true, features: [] }), syntheticSource()).reason, 'explicit_nodata');
  const overlap = resolveComponent(matches({ features: [feature('A'), feature('B')] }), syntheticSource());
  assert.equal(overlap.reason, 'ambiguous_overlap'); assert.equal(overlap.sourceClassifications.length, 2);
  const record = syntheticSource(); record.rules.overlapResolution = { priority: ['Synthetic B', 'Synthetic A'], evidenceRefs: ['synthetic-document'] };
  assert.equal(resolveComponent(matches({ features: [feature('A'), feature('B')] }), record).classification, 'Synthetic B');
});
test('unknown values remain unsupported and original attributes are preserved', () => {
  assert.equal(resolveComponent(matches({ features: [feature('UNKNOWN')] }), syntheticSource()).reason, 'unsupported_classification');
  assert.equal(resolveComponent(matches(), syntheticSource()).sourceClassifications[0].values.originalOtherField, 42);
});
test('outside pilot short circuits all hazard queries; independent SQL failure retains other results', async () => {
  const manifest = syntheticManifest();
  const context = { releaseId: manifest.releaseId, boundaryId: 'synthetic-boundary', hazardPackages: manifest.hazards };
  let queries = 0;
  const store = { isEligible: async () => false, queryComponent: async () => { queries++; return matches(); } };
  const outside = await assessReleasePoint({ latitude: 0, longitude: 0 }, context, { store });
  assert.equal(queries, 0); assert.ok(outside.hazards.every(h => h.reason === 'outside_pilot'));
  store.isEligible = async () => true;
  store.queryComponent = async () => { if (++queries === 2) throw new Error('database internal failure'); return matches(); };
  const partial = await assessReleasePoint({ latitude: 0, longitude: 0 }, context, { store });
  assert.deepEqual(partial.hazards.map(h => h.state), ['available', 'error', 'available']);
});

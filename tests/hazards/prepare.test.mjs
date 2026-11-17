import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getGuide, suggestedGuides, preparePhases } from '../../src/resident/prepare.js';
import { syntheticAssessment, syntheticManifest, withExtraScenario } from '../helpers/hazard-fixtures.mjs';
import { presentHazard } from '../../src/resident/presentation.js';

test('guide lookup uses the exact hazard, phase and language without fallback', () => {
  const englishGuide = { hazardId: 'flood', phase: 'prepare', language: 'en' };
  const catalog = { guides: [englishGuide] };
  assert.equal(getGuide(catalog, 'flood', 'prepare', 'en'), englishGuide);
  assert.equal(getGuide(catalog, 'flood', 'prepare', 'fil'), null);
  assert.equal(getGuide(catalog, 'invalid', 'prepare', 'en'), null);
  assert.equal(getGuide(catalog, 'flood', 'during', 'en'), null);
  assert.deepEqual(preparePhases, ['prepare', 'worsening', 'during', 'after']);
});

test('suggestions keep hazard order and reuse presentation copy in both languages', () => {
  const assessment = syntheticAssessment();
  const release = syntheticManifest();
  assessment.hazards.reverse();
  release.hazards.reverse();
  for (const language of ['en', 'fil']) {
    const suggestions = suggestedGuides(assessment, release, language);
    assert.deepEqual(suggestions.map(item => item.hazardId), ['flood', 'landslide', 'surge']);
    const view = presentHazard(assessment.hazards[2].results[0], language, release.hazards[2].scenarios[0]);
    assert.deepEqual(suggestions[0], { hazardId: 'flood', label: view.label, description: view.description });
  }
});

test('only the assessment default scenario is suggested against its matching package', () => {
  const assessment = syntheticAssessment();
  const release = withExtraScenario(syntheticManifest());
  const alternate = structuredClone(assessment.hazards[0].results[0]);
  Object.assign(alternate, { ...release.hazards[0].scenarios[1], classification: 'Synthetic B' });
  assessment.hazards[0].results.unshift(alternate);
  assert.equal(suggestedGuides(assessment, release)[0].label, 'Synthetic A hazard level');
  assessment.hazards[0].defaultScenario = alternate.scenario.id;
  assert.equal(suggestedGuides(assessment, release)[0].label, 'Synthetic B hazard level');
  release.hazards[0].scenarios.pop();
  assert.deepEqual(suggestedGuides(assessment, release).map(item => item.hazardId), ['landslide', 'surge']);
});

test('missing, malformed and mismatched release contexts cannot suggest guides', () => {
  const assessment = syntheticAssessment(), release = syntheticManifest();
  for (const missing of [null, {}, { hazards: {} }, { releaseId: 'synthetic-release', hazards: [null] }]) {
    assert.deepEqual(suggestedGuides(missing, release), []);
    assert.deepEqual(suggestedGuides(assessment, missing), []);
  }
  assert.deepEqual(suggestedGuides(assessment, { ...release, releaseId: 'other' }), []);
  for (const key of ['datasetId', 'datasetVersion', 'hazardId']) {
    const changed = structuredClone(assessment);
    changed.hazards[0].results[0][key] = 'other';
    assert.deepEqual(suggestedGuides(changed, release).map(item => item.hazardId), ['landslide', 'surge']);
  }
  const changed = structuredClone(assessment);
  changed.hazards[0].results[0].scenario.meaning = 'Different source scenario';
  assert.deepEqual(suggestedGuides(changed, release).map(item => item.hazardId), ['landslide', 'surge']);
  assert.deepEqual(suggestedGuides({ ...assessment, hazards: [] }, release), []);
});

test('nonqualifying indicators including documented no intersection are excluded', () => {
  const release = syntheticManifest();
  for (const state of ['unavailable', 'loading', 'error', 'unknown', 'ambiguous', 'none']) {
    const assessment = syntheticAssessment();
    for (const entry of assessment.hazards) Object.assign(entry.results[0], { state, classification: null, reason: 'outside_pilot' });
    assert.deepEqual(suggestedGuides(assessment, release), []);
  }
  release.hazards[0].scenarios[0].sourceRecords[0].rules.noIntersectionClass = { classification: 'Synthetic A' };
  assert.deepEqual(suggestedGuides(syntheticAssessment(), release).map(item => item.hazardId), ['landslide', 'surge']);
});

test('legacy demo and demo_source_map indicators preserve the coverage caveat', () => {
  for (const modern of [false, true]) {
    const assessment = syntheticAssessment(), release = syntheticManifest();
    const pkg = release.hazards[0].scenarios[0], result = assessment.hazards[0].results[0], record = pkg.sourceRecords[0];
    record.usage = 'demo';
    result.sourceClassifications = [{ componentId: record.componentId, datasetId: record.datasetId, datasetVersion: record.datasetVersion, values: { code: 'A' } }];
    Object.assign(result, modern
      ? { classificationBasis: 'demo_source_map' }
      : { state: 'unavailable', reason: 'coverage_unverified', classification: null });
    assert.match(suggestedGuides(assessment, release)[0].description, /Coverage at this point has not been verified/);
    const filipino = suggestedGuides(assessment, release, 'fil')[0];
    assert.equal(filipino.description, 'Antas mula sa pinagmulang mapa sa napiling punto. Hindi pa nabeberipika ang saklaw ng datos sa puntong ito.');
    assert.doesNotMatch(filipino.description, /Mapped source level|Coverage at this point/);
    result.state = 'unavailable';
    result.reason = 'ambiguous_overlap';
    assert.deepEqual(suggestedGuides(assessment, release).map(item => item.hazardId), ['landslide', 'surge']);
  }
});

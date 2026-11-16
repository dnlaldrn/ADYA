import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hazardReply } from '../../src/resident/scout.js';
import { syntheticAssessment } from '../helpers/hazard-fixtures.mjs';

const ready = (assessment = syntheticAssessment()) => ({ session: { phase: 'ready', assessment } });
const text = (message, options = ready()) => hazardReply(message, options)?.text;

test('a general hazard question lists all three hazards with source and caveat', () => {
  const reply = text('is my area prone to flood, landslide or storm surge or anything related');
  assert.match(reply, /^NOAH hazard maps at your pinned location:/);
  assert.match(reply, /• Flood: Synthetic A hazard level \(Synthetic scenario for software tests only\)/);
  assert.match(reply, /• Landslide susceptibility: Synthetic A hazard level/);
  assert.match(reply, /• Storm surge: Synthetic A hazard level/);
  assert.match(reply, /Source: Synthetic test publisher\. These are modeled hazard levels for this point, not current conditions and not a guarantee of safety\.$/);
  for (const message of ['What hazards are here?', 'What is my risk?', 'May panganib ba dito?', 'explain my assessment'])
    assert.equal(text(message).match(/•/g).length, 3, message);
});

test('naming hazards answers only those hazards', () => {
  assert.equal(text('Baha ba dito?').match(/•/g).length, 1);
  assert.match(text('Baha ba dito?'), /• Flood:/);
  assert.match(text('storm surge?'), /• Storm surge:/);
  assert.equal(text('flood or landslide?').match(/•/g).length, 2);
  // A weather word does not turn a hazard question into a forecast.
  assert.match(text('Will it flood tomorrow?'), /• Flood: Synthetic A hazard level[\s\S]*not current conditions/);
});

test('questions for other answer paths return null', () => {
  for (const message of ['Will it rain tomorrow?', 'hello', 'Is there a flood warning?', 'typhoon signal?', 'may babala ba ng baha?', 'Should I evacuate because of the flood?', 'Is it safe?'])
    assert.equal(hazardReply(message, ready()), null, message);
});

test('a safety question about a hazard refuses to confirm safety, then gives the levels', () => {
  const reply = text('Is my house safe from flood?');
  assert.match(reply, /^I can't tell you whether it's safe\. Follow your barangay or LGU, and PAGASA\. NOAH hazard maps/);
  assert.match(reply, /• Flood:/);
  assert.doesNotMatch(reply, /\bis safe\b|\bare safe\b/i);
});

test('no level is stated without a validated result', () => {
  const loading = text('flood', { session: { phase: 'loading_assessment' } });
  assert.equal(loading, 'The hazard assessment is still loading. Ask again in a moment.');
  assert.equal(text('flood', { session: { phase: 'error' } }), 'No hazard result is available for this location.');
  assert.equal(text('flood', { session: { phase: 'error' }, online: false }), 'No hazard result is available for this location. Offline, only the saved area has one.');
  const assessment = syntheticAssessment();
  assessment.hazards[0].results[0] = { ...assessment.hazards[0].results[0], state: 'unavailable', classification: null, reason: 'outside_pilot' };
  assert.match(text('flood', ready(assessment)), /• Flood: Unavailable — Outside pilot coverage/);
  assert.doesNotMatch(text('flood', ready(assessment)), /Synthetic A|Source:/);
  // A missing hazard entry is listed, not dropped.
  const partial = syntheticAssessment();
  partial.hazards = partial.hazards.filter(h => h.hazardId !== 'surge');
  const reply = text('hazards', ready(partial));
  assert.match(reply, /• Storm surge: Unavailable — This hazard has no validated result\./);
  assert.match(reply, /• Flood: Synthetic A hazard level/);
});

test('Filipino mode uses Filipino labels and fixed sentences', () => {
  const reply = text('baha', { ...ready(), language: 'fil' });
  assert.match(reply, /^Mga hazard map ng NOAH sa iyong naka-pin na lokasyon:/);
  assert.match(reply, /• Flood: Synthetic A na antas ng hazard/);
  assert.match(reply, /Pinagmulan: Synthetic test publisher\. Mga na-modelong antas ng hazard ito para sa puntong ito, hindi kasalukuyang kalagayan at hindi garantiya ng kaligtasan\.$/);
});

test('everyday words and forecast or what-to-do questions are not taken as hazard questions', () => {
  for (const message of [
    'Uulan ba bukas sa bahay namin?', 'Bahagyang maulap ba bukas?', 'Bahala na', 'May bahaghari ba?',
    'What is the risk of rain tomorrow?', 'What was the result of the forecast?', 'Delikado ba lumabas bukas?', 'Is it brisk outside?',
    'How do I prepare for a flood?', 'Ano ang gagawin kapag may baha?', 'What should I do during a landslide?', 'flood safety tips',
  ]) assert.equal(hazardReply(message, ready()), null, message);
  for (const message of ['Bumabaha ba dito?', 'Babahain ba kami?', 'baha'])
    assert.match(text(message), /• Flood:/, message);
});

test('an available level keeps the note the panel shows with it', () => {
  const assessment = syntheticAssessment();
  assessment.hazards[0].results[0] = { ...assessment.hazards[0].results[0], classificationBasis: 'demo_source_map' };
  assert.match(text('flood', ready(assessment)), /• Flood: Synthetic A hazard level \(Synthetic scenario for software tests only\) Mapped source level at the selected point\. Coverage at this point has not been verified\./);
  assert.doesNotMatch(text('landslide', ready(assessment)), /Coverage at this point/);
});

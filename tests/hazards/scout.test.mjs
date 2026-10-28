import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getScoutReply } from '../../src/resident/scout.js';
import { syntheticAssessment } from '../helpers/hazard-fixtures.mjs';
test('Scout explains actual context and supplies structured result links', () => {
  const reply=getScoutReply('Explain my flood result',{session:{phase:'ready',assessment:syntheticAssessment()},language:'en'});
  assert.match(reply.text,/Synthetic A/);assert.match(reply.text,/Synthetic test publisher/);assert.equal(reply.links[0].hazardId,'flood');
  const next=syntheticAssessment();next.hazards[0].results[0].classification='Synthetic B';
  assert.match(getScoutReply('flood',{session:{phase:'ready',assessment:next}}).text,/Synthetic B/);
});
test('Scout never guesses through loading, ambiguous or failed context and retains refusals', () => {
  assert.doesNotMatch(getScoutReply('flood',{session:{phase:'loading_assessment'}}).text,/Synthetic A|medium|low|high/i);
  const assessment=syntheticAssessment();assessment.hazards[0].results[0]={...assessment.hazards[0].results[0],state:'unavailable',classification:null,reason:'ambiguous_overlap'};
  assert.match(getScoutReply('flood',{session:{phase:'ready',assessment}}).text,/Unavailable/);
  assert.match(getScoutReply('guarantee a safe evacuation route',{session:{phase:'ready',assessment}}).text,/cannot confirm safety/i);
});

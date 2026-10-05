import test from 'node:test';
import assert from 'node:assert/strict';
import { renderResearchReport } from '../../tools/hazards/geometry-research-report.mjs';

test('static report escapes evidence and uses local links with explicit omissions', () => {
  const result = { approvalStatus: 'not-approved', findingsStatus: 'unresolved', toolVersions: {}, settings: {}, features: [{sourceId: '<script>alert(1)</script>', layer: 'test', featureId: '0'}], artifactHashes: { 'candidates.jsonl': 'abc' } };
  const report = renderResearchReport(result, {panels: [{ label: '<img src=x>', omitted: true, notice: 'Panel omitted: limit exceeded', extent: [0,1,0,1], lines: [] }]});
  assert.match(report, /not-approved/); assert.match(report, /comparison-only/);
  assert.match(report, /&lt;script&gt;/); assert.doesNotMatch(report, /<script|<img|https?:\/\//);
  assert.match(report, /Panel omitted/); assert.match(report, /href="candidates.jsonl"/);
});
test('SVG has bounded coordinates, a method legend and readable labels', () => {
  const report = renderResearchReport({ toolVersions: {}, settings: {}, features: [], artifactHashes: {} }, {panels: [{ label: 'detail', notice: 'Display-only', omitted: false, extent: [0,2,0,2], lines: [{method: 'original', points: [[0,0],[2,2]]}] }]});
  assert.match(report, /<svg/); assert.match(report, /original/i); assert.match(report, /linework/i); assert.match(report, /structure/i);
  assert.doesNotMatch(report, /NaN|Infinity/);
  assert.throws(() => renderResearchReport({ features: [], artifactHashes: {} }, {panels: [{extent: [0,1,0,1], lines: [{method:'original', points: [[NaN,0],[0,0]]}]}]}));
});

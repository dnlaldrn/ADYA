import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptanceInventory, acceptanceReview } from '../helpers/geometry-acceptance-fixtures.mjs';

test('offline review discloses deferred status, complete links and bounded escaped content',async()=>{
  const {renderAcceptanceReport}=await import('../../tools/hazards/geometry-acceptance-report.mjs');
  const inventory=acceptanceInventory(),worksheet=acceptanceReview(inventory);worksheet.sources[0].rationale='<script>alert(1)</script>';
  const html=renderAcceptanceReport({inventory,worksheet,panels:{panels:[]}});
  assert.match(html,/not-approved/);assert.match(html,/sampling/i);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script|https?:\/\//i);
  assert.match(html,/changes\/flood-linework.geojson/);assert.match(html,/changes\/flood-structure.geojson/);assert.match(html,/:focus-visible/);
});

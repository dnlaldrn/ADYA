import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAutomaticLayers, initialLayers } from '../../src/resident/assessment.js';
test('regional mode cannot manufacture disconnected weather overlays', () => {
  const layers=getAutomaticLayers(8, initialLayers, { warnings:false,weather:false,forecast:false,rainfall:false,flood:true });
  assert.equal(layers.forecast,false); assert.equal(layers.rainfall,false);
});

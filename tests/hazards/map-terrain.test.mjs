import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installMapTerrain, terrainSourceId, terrainShadeId } from '../../src/resident/mapTerrain.js';

function fixture() {
  const sources = new Map(), layers = new Map(), events = new Map(), statuses = [];
  const map = {
    pitch: 0, terrain: null,
    getPitch() { return this.pitch; },
    getSource: id => sources.get(id),
    addSource: (id, source) => sources.set(id, source),
    removeSource: id => sources.delete(id),
    getStyle: () => ({ layers: [{ id: 'roads', type: 'line' }] }),
    getLayer: id => layers.get(id),
    addLayer: (layer, beforeId) => layers.set(layer.id, { ...layer, beforeId, layout: {} }),
    removeLayer: id => layers.delete(id),
    setLayoutProperty: (id, name, value) => { layers.get(id).layout[name] = value; },
    setTerrain(terrain) { this.terrain = terrain; },
    on: (event, callback) => events.set(event, callback),
    off: event => events.delete(event),
  };
  const dispose = installMapTerrain(map, state => statuses.push(state));
  const tilt = value => { map.pitch = value; events.get('pitch')(); };
  return { map, events, statuses, dispose, tilt };
}

test('terrain loads only in tilted views at real scale and clears on return to top-down', () => {
  const { map, events, statuses, dispose, tilt } = fixture();
  try {
    assert.equal(map.getSource(terrainSourceId), undefined);
    tilt(45);
    assert.deepEqual(map.terrain, { source: terrainSourceId, exaggeration: 1 });
    assert.equal(map.getSource(terrainSourceId).encoding, 'terrarium');
    assert.equal(map.getSource(terrainSourceId).tileSize, 512);
    assert.equal(map.getLayer(terrainShadeId).beforeId, 'roads');
    assert.equal(map.getLayer(terrainShadeId).layout.visibility, 'visible');
    events.get('sourcedata')({ sourceId: terrainSourceId, sourceDataType: 'metadata', isSourceLoaded: true });
    assert.equal(statuses.at(-1), 'loading');
    events.get('sourcedata')({ sourceId: terrainSourceId, tile: { dem: {} }, isSourceLoaded: true });
    assert.equal(statuses.at(-1), 'available');
    tilt(0);
    assert.equal(map.terrain, null);
    assert.equal(map.getLayer(terrainShadeId).layout.visibility, 'none');
    assert.equal(statuses.at(-1), 'inactive');
  } finally { dispose(); }
  assert.equal(events.size, 0);
});

test('elevation errors fall back to flat terrain and allow a fresh attempt', () => {
  const { map, events, statuses, dispose, tilt } = fixture();
  try {
    tilt(45);
    events.get('error')({ sourceId: 'hazards' });
    assert.equal(statuses.at(-1), 'loading');
    events.get('error')({ sourceId: terrainSourceId });
    assert.equal(map.terrain, null);
    assert.equal(map.getSource(terrainSourceId), undefined);
    assert.equal(map.getSource(terrainShadeId), undefined);
    assert.equal(map.getLayer(terrainShadeId), undefined);
    assert.equal(statuses.at(-1), 'unavailable');
    events.get('sourcedata')({ sourceId: terrainSourceId, tile: { dem: {} }, isSourceLoaded: true });
    assert.equal(statuses.at(-1), 'unavailable');
    tilt(0); tilt(45);
    assert.ok(map.getSource(terrainSourceId));
    assert.equal(statuses.at(-1), 'loading');
  } finally { dispose(); }
});

test('stalled elevation loading times out without blocking the basemap', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { map, statuses, dispose, tilt } = fixture();
  try {
    tilt(45);
    context.mock.timers.tick(15000);
    assert.equal(map.terrain, null);
    assert.equal(statuses.at(-1), 'unavailable');
  } finally { dispose(); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFacilities, facilityQuery, facilityRadiusKm } from '../../src/resident/mapFacilities.js';

const location = { lat: 14, lon: 121 };

test('facility data preserves categories, validates coordinates and does not assume evacuation use', () => {
  const elements = [
    { type: 'node', id: 1, lat: 14, lon: 121, tags: { amenity: 'hospital', name: '<Hospital>' } },
    { type: 'way', id: 2, center: { lat: 14, lon: 121 }, tags: { amenity: 'school', 'operator:type': 'government' } },
    { type: 'node', id: 3, lat: 14, lon: 121, tags: { amenity: 'school' } },
    { type: 'node', id: 4, lat: 14, lon: 121, tags: { emergency: 'assembly_point' } },
    { type: 'node', id: 5, lat: 14, lon: 121, tags: { amenity: 'school', 'emergency:social_facility': 'shelter' } },
    { type: 'node', id: 6, lat: 95, lon: 121, tags: { amenity: 'police' } },
    { type: 'node', id: 7, lat: 14, lon: 121, tags: { amenity: 'cafe' } },
  ];
  const facilities = readFacilities({ elements }, location);
  assert.deepEqual(facilities.map(item => item.category), ['Hospital', 'Public school', 'School', 'Assembly point', 'Evacuation shelter']);
  assert.equal(facilities[0].name, '<Hospital>');
  assert.equal(facilities[0].distanceKm, 0);
  assert.deepEqual(facilities[1].coordinates, [121, 14]);
  assert.throws(() => readFacilities({ remark: 'runtime error: timeout', elements: [] }, location));
  assert.throws(() => readFacilities({}, location));
});

test('query searches within two kilometers of the selected location', () => {
  const query = facilityQuery(location);
  assert.equal(facilityRadiusKm, 2);
  const bounds = query.match(/\[bbox:([^\]]+)\]/)[1].split(',').map(Number);
  assert.ok(bounds[0] > 13.9819 && bounds[0] < 13.9821 && bounds[2] > 14.0179 && bounds[2] < 14.0181);
  assert.ok(bounds[1] > 120.9814 && bounds[1] < 120.9816 && bounds[3] > 121.0184 && bounds[3] < 121.0186);
  assert.doesNotMatch(query, /around:|\[name~/);
  for (const category of ['hospital', 'police', 'fire_station', 'school', 'assembly_point', 'emergency:social_facility']) assert.ok(query.includes(category));
  assert.match(query, /out center tags/);
  const wrapped = facilityQuery({ lat: 0, lon: 179.99 }).match(/\[bbox:([^\]]+)\]/)[1].split(',').map(Number);
  assert.ok(wrapped[1] > wrapped[3]);
  const polar = facilityQuery({ lat: 89.99, lon: 0 }).match(/\[bbox:([^\]]+)\]/)[1].split(',').map(Number);
  assert.equal(polar[1], -180);
  assert.equal(polar[2], 90);
  assert.equal(polar[3], 180);
});

test('named evacuation shelters are retained without including ordinary roadside shelters', () => {
  const shelter = (id, name) => ({ type: 'node', id, lat: 14, lon: 121, tags: { amenity: 'shelter', name } });
  const facilities = readFacilities({ elements: [shelter(1, 'Barangay Evacuation Center'), shelter(2, 'Bus shelter')] }, location);
  assert.deepEqual(facilities.map(item => item.category), ['Evacuation shelter']);
  assert.doesNotMatch(facilityQuery(location), /community_centre/);
});

test('community centers are excluded while explicitly tagged evacuation shelters remain', () => {
  const center = (id, tags) => ({ type: 'node', id, lat: 14, lon: 121, tags: { amenity: 'community_centre', ...tags } });
  const facilities = readFacilities({ elements: [center(1, { name: 'Community Center' }), center(2, { name: 'Evacuation Center', 'emergency:social_facility': 'shelter' })] }, location);
  assert.deepEqual(facilities.map(item => item.id), ['node/2']);
  assert.equal(facilities[0].category, 'Evacuation shelter');
});

test('facility centers outside the radius are excluded, including polygon centers', () => {
  const facility = (id, lat, lon) => ({ type: 'way', id, center: { lat, lon }, tags: { amenity: 'hospital' } });
  const facilities = readFacilities({ elements: [facility(1, 14.0179, 121), facility(2, 14.0181, 121), facility(3, 14, 121.019)] }, location);
  assert.deepEqual(facilities.map(item => item.id), ['way/1']);
  assert.ok(facilities[0].distanceKm > 1.9 && facilities[0].distanceKm <= facilityRadiusKm);
  assert.equal(readFacilities({ elements: [facility(4, 0, -179.995)] }, { lat: 0, lon: 179.99 }).length, 1);
});

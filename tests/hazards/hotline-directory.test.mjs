import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveHotlineArea, selectHotlines } from '../../src/resident/hotlines.js';

const directory = JSON.parse(readFileSync(new URL('../../data/hotlines/batangas.json', import.meta.url)));
const area = fields => resolveHotlineArea(fields, directory.municipalities);

test('administrative fields resolve aliases without matching barangay names', () => {
  assert.equal(area({ countrycode: 'PH', state: 'Batangas', city: 'Batangas City', district: 'Balete' }).municipalityId, 'batangas-city');
  assert.equal(area({ countrycode: 'ph', state: 'Batangas', city: 'City of Santo Tomas' }).municipalityId, 'santo-tomas-city');
  assert.equal(area({ countrycode: 'PH', state: 'Batangas', city: 'Sta. Teresita' }).municipalityId, 'santa-teresita');
  assert.equal(area({ countrycode: 'PH', state: 'Batangas', district: 'San Jose' }).municipalityId, null);
  assert.equal(area({ countrycode: 'PH', state: 'Laguna', city: 'San Juan' }).batangas, false);
  assert.equal(area({ countrycode: 'US', state: 'Batangas', city: 'San Juan' }).philippines, false);
  assert.equal(area({ state: 'Batangas', city: 'San Juan' }).batangas, false);
});

test('Photon town records resolve San Pascual without treating named businesses or barangays as municipalities', () => {
  const town = { countrycode: 'PH', state: 'Batangas', type: 'city', osm_key: 'place', osm_value: 'town', name: 'San Pascual' };
  assert.equal(area(town).municipalityId, 'san-pascual');
  assert.equal(area({ ...town, osm_value: 'city', name: 'Calaca' }).municipalityId, 'calaca-city');
  assert.equal(area({ ...town, type: 'house', osm_key: 'amenity', osm_value: 'hospital' }).municipalityId, null);
  assert.equal(area({ ...town, osm_value: 'village', name: 'Balete' }).municipalityId, null);
  assert.equal(area({ ...town, city: 'Batangas City', name: 'San Pascual' }).municipalityId, 'batangas-city');
  assert.equal(area({ ...town, state: 'Masbate' }).municipalityId, null);
  assert.equal(area({ ...town, type: 'district', osm_value: 'city', name: 'Tanauan', city: 'Poblacion' }).municipalityId, 'tanauan-city');
});

test('all 34 localities resolve city addresses and town features to their own local contacts', () => {
  for (const town of directory.municipalities) {
    const name = town.name.replace(/ City$/, '');
    const formats = [
      { countrycode: 'PH', state: 'Batangas', city: name },
      { countrycode: 'PH', state: 'Batangas', type: 'city', osm_key: 'place', osm_value: town.name.endsWith(' City') ? 'city' : 'town', name },
    ];
    for (const fields of formats) {
      const resolved = area(fields);
      assert.equal(resolved.municipalityId, town.id, town.name);
      const contacts = selectHotlines(directory, resolved);
      assert.ok(contacts.some(contact => contact.municipalityId === town.id), `${town.name} has local contacts`);
      assert.ok(contacts.every(contact => contact.scope !== 'municipality' || contact.municipalityId === town.id || contact.listedForMunicipalityIds?.includes(town.id)), `${town.name} does not inherit unrelated local contacts`);
    }
  }
});

test('filter includes local, labelled referrals, provincial and national contacts in order', () => {
  const selected = selectHotlines(directory, area({ countrycode: 'PH', state: 'Batangas', city: 'Lian' }));
  assert.equal(selected[0].municipalityId, 'lian');
  assert.ok(selected.some(h => h.municipalityId === 'nasugbu' && h.listedForMunicipalityIds.includes('lian')));
  assert.ok(selected.some(h => h.scope === 'province'));
  assert.ok(selected.some(h => h.scope === 'national'));
  assert.ok(!selected.some(h => h.municipalityId === 'san-jose'));
  assert.equal(selectHotlines(directory, area({ countrycode: 'PH', state: 'Laguna' })).every(h => h.scope === 'national'), true);
  assert.equal(selectHotlines(directory, area({ countrycode: 'US' })).length, 0);
});

test('search stays within eligible contacts and accepts domestic/international phone punctuation', () => {
  const lian = area({ countrycode: 'PH', state: 'Batangas', city: 'Lian' });
  assert.ok(selectHotlines(directory, lian, '0965 210 5769').some(h => h.municipalityId === 'lian'));
  assert.ok(selectHotlines(directory, lian, '+63 965-210-5769').some(h => h.municipalityId === 'lian'));
  assert.equal(selectHotlines(directory, lian, 'San Juan').length, 0);
  assert.ok(selectHotlines(directory, lian, 'Nasugbu').length > 0);
  assert.equal(selectHotlines(directory, lian, 'nothing matching').length, 0);
});

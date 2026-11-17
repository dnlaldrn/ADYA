import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hotlineReply } from '../../src/resident/hotlines.js';

const directory = JSON.parse(readFileSync(new URL('../../data/hotlines/batangas.json', import.meta.url)));
const lipa = { philippines: true, batangas: true, municipalityId: 'lipa-city' };
const national = { philippines: true, batangas: false, municipalityId: null };
const reply = (message, area = lipa, language = 'en') => hotlineReply(message, directory, area, language);

test('weather, hazard and warning questions are not hotline questions', () => {
  for (const message of ['Will it rain tomorrow?', 'What signal number is Batangas under?', 'Is my area prone to flooding?', 'Should I evacuate?'])
    assert.equal(reply(message), null, message);
});

test('a hotline question lists the saved area first, from the directory', () => {
  const r = reply('What is the emergency hotline?');
  assert.equal(r.text, 'Hotlines for Lipa City, Batangas:');
  assert.ok(r.hotlines.length > 0 && r.hotlines.length <= 5);
  assert.equal(r.hotlines[0].municipalityId, 'lipa-city');
  assert.match(r.note, /official listings saved in ADYA \(checked 2026-10-14\).*call 911/);
  for (const message of ["What's the police number?", 'who do I call for help', 'ambulance', 'MDRRMO contact', 'numero ng bumbero'])
    assert.ok(reply(message), message);
});

test('a town named in the question wins over the saved area', () => {
  const r = reply('hotline sa Tanauan', national);
  assert.equal(r.text, 'Hotlines for Tanauan City, Batangas:');
  assert.equal(r.hotlines[0].municipalityId, 'tanauan-city');
  assert.equal(reply('Sto. Tomas hotline', national).hotlines[0].municipalityId, 'santo-tomas-city');
  assert.equal(reply('Batangas City hotline', national).hotlines[0].municipalityId, 'batangas-city');
  // "Batangas" alone is the province, not Batangas City.
  const province = reply('hotlines in Batangas', national);
  assert.equal(province.text, 'Hotlines for Batangas:');
  assert.ok(province.hotlines.every((h) => h.scope !== 'municipality'));
});

test('a service named in the question filters the list, and says so when none is listed', () => {
  const r = reply('police hotline in Tanauan');
  assert.ok(r.hotlines.length > 0 && r.hotlines.every((h) => h.contactType === 'police-station'));
  const none = reply('police hotline');
  assert.equal(none.text, 'No police contact is listed for Lipa City, Batangas. Other hotlines:');
  assert.ok(none.hotlines.length > 0);
});

test('outside Batangas (or unknown) only national hotlines are listed', () => {
  const r = reply('emergency hotline', national);
  assert.equal(r.text, 'Hotlines for the Philippines:');
  assert.ok(r.hotlines.every((h) => h.scope === 'national'));
});

test('Filipino wording', () => {
  const r = reply('Ano ang hotline?', lipa, 'fil');
  assert.equal(r.text, 'Mga hotline para sa Lipa City, Batangas:');
  assert.match(r.note, /911/);
  assert.equal(reply('hotline ng pulis', lipa, 'fil').text, 'Walang nakalistang kontak ng pulis para sa Lipa City, Batangas. Iba pang hotline:');
});

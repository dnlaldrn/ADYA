import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const directory = JSON.parse(readFileSync(new URL('../../data/hotlines/batangas.json', import.meta.url), 'utf8'));

test('Batangas directory preserves official provenance, categories and location scope', () => {
  assert.equal(directory.countryCode, 'PH');
  assert.equal(directory.province, 'Batangas');
  assert.equal(directory.coverageComplete, false);
  assert.deepEqual(directory.categories.map(category => category.id), ['emergency-rescue', 'disaster-response', 'evacuation-assistance', 'medical-help']);
  const categories = new Set(directory.categories.map(category => category.id));
  const municipalities = new Set(directory.municipalities.map(place => place.id));
  assert.equal(municipalities.size, 34);
  assert.equal(directory.municipalities.length, municipalities.size);
  const ids = new Set();
  for (const hotline of directory.hotlines) {
    assert.ok(hotline.id && hotline.name && hotline.agency);
    assert.ok(!ids.has(hotline.id), `Duplicate record: ${hotline.id}`);
    ids.add(hotline.id);
    assert.ok(hotline.categories.length && hotline.categories.every(id => categories.has(id)), hotline.id);
    assert.ok(['national', 'province', 'municipality'].includes(hotline.scope), hotline.id);
    assert.ok(hotline.scope === 'municipality' ? municipalities.has(hotline.municipalityId) : hotline.municipalityId === null, hotline.id);
    assert.ok(['official-source-listed', 'user-supplied', 'mixed-evidence'].includes(hotline.verificationStatus));
    assert.equal(hotline.agencyConfirmedOn, null);
    assert.ok(hotline.sourceIds.length, hotline.id);
    for (const sourceId of hotline.sourceIds) {
      const source = directory.sources[sourceId];
      assert.ok(source, `${hotline.id}: missing source ${sourceId}`);
      assert.equal(source.checkedOn, directory.sourceCheckedOn);
      if (source.kind === 'user-supplied') {
        assert.equal(source.url, null);
        assert.equal(source.publishedOn, null);
        assert.match(source.evidenceFile, /^user-submitted-hotlines\.md#/);
        assert.ok(readFileSync(new URL(`../../data/hotlines/${source.evidenceFile.split('#')[0]}`, import.meta.url), 'utf8').includes(source.evidenceFile.split('#')[1]));
      } else {
        const host = new URL(source.url).hostname;
        assert.ok(host.endsWith('.gov.ph') || host === 'redcross.org.ph', `${hotline.id}: nonofficial source`);
      }
    }
  }
  for (const category of categories) assert.ok(directory.hotlines.some(hotline => hotline.categories.includes(category)), category);
});

test('listed phone numbers are dialable without inventing digits or silently dialing extensions', () => {
  const seen = new Set();
  for (const hotline of directory.hotlines) {
    assert.ok(hotline.phones.length, hotline.id);
    for (const phone of hotline.phones) {
      assert.ok(['call', 'sms'].includes(phone.channel));
      assert.match(phone.number, /^(?:911|143|\+639\d{9}|\+6343\d{7}|\+632\d{8})$/, `${hotline.id}: ${phone.number}`);
      const digits = phone.sourceNumber.replace(/\D/g, '');
      assert.ok(phone.number === digits || phone.number === `+${digits}` || phone.number === `+63${digits.slice(1)}` || phone.number === `+6343${digits}`, `${hotline.id}: source digits changed`);
      assert.ok(phone.extensions.every(extension => /^\d+$/.test(extension)));
      const key = `${phone.channel}:${phone.number}:${phone.extensions.join(',')}`;
      assert.ok(!seen.has(key), `${hotline.id}: duplicate phone ${phone.number}`);
      seen.add(key);
    }
  }
  assert.ok(directory.hotlines.some(hotline => hotline.phones.some(phone => phone.channel === 'sms')));
  assert.ok(directory.hotlines.some(hotline => hotline.phones.some(phone => phone.extensions.length)));
  const listedNumbers = new Set(directory.hotlines.flatMap(hotline => hotline.phones.map(phone => phone.number)));
  assert.ok(!listedNumbers.has('+63905669927'));
  assert.ok(!listedNumbers.has('+639238508183'));
  assert.deepEqual(directory.reviewQueue, []);
});

test('submitted evidence stays distinct from official listings and shared branch referrals stay with their branch', () => {
  const record = id => directory.hotlines.find(hotline => hotline.id === id);
  assert.equal(record('submission-malvar-mdrrmo')?.verificationStatus, 'user-supplied');
  assert.equal(record('submission-san-jose-mdrrmo')?.phones[0].extensions[0], '5004');
  const fire = record('bauan-fire');
  assert.equal(fire.verificationStatus, 'mixed-evidence');
  assert.equal(fire.phones.find(phone => phone.number === '+639184993938').verificationStatus, 'user-supplied');
  assert.equal(fire.phones.find(phone => phone.number === '+63437271140').verificationStatus, 'official-source-listed');
  const nasugbu = record('submission-nasugbu-red-cross');
  assert.equal(nasugbu.municipalityId, 'nasugbu');
  assert.ok(nasugbu.listedForMunicipalityIds.includes('lian'));
  const listed = new Set(directory.hotlines.flatMap(hotline => hotline.phones.map(phone => phone.number)));
  for (const number of ['+639303853051', '+639913454712']) assert.ok(!listed.has(number), `Review-only number published: ${number}`);
  for (const hotline of directory.hotlines) {
    for (const id of hotline.listedForMunicipalityIds ?? []) assert.ok(directory.municipalities.some(place => place.id === id));
    for (const phone of hotline.phones) {
      assert.ok(phone.sourceIds?.length, hotline.id);
      assert.ok(phone.sourceIds.every(id => directory.sources[id] && hotline.sourceIds.includes(id)), hotline.id);
      const official = phone.sourceIds.some(id => directory.sources[id].kind !== 'user-supplied');
      assert.equal(phone.verificationStatus, official ? 'official-source-listed' : 'user-supplied', hotline.id);
    }
  }
});

test('user corrections retain shared routes and hospital contacts and replace San Jose Red Cross referrals', () => {
  const record = id => directory.hotlines.find(hotline => hotline.id === id);
  const numbers = id => record(id)?.phones.map(phone => phone.number);
  assert.deepEqual(numbers('san-juan-ambulance'), ['+639656696927']);
  assert.deepEqual(numbers('san-juan-rescue'), ['+639985905102']);
  assert.deepEqual(numbers('tanauan-red-cross'), ['+639303583051', '+639277004330']);
  assert.ok(numbers('padre-garcia-shared-routing').includes('+639286637762'));
  assert.equal(record('padre-garcia-shared-routing').contactType, 'shared-routing');
  assert.equal(numbers('batangas-medical-center').length, 5);
  assert.deepEqual(numbers('submission-san-jose-rhu'), ['+63437861637', '+63437794553']);
  assert.deepEqual(numbers('san-jose-rhu-ambulance'), ['+639171735818', '+63437798553']);
  assert.deepEqual(numbers('submission-san-jose-district-hospital'), ['+63437415456', '+63437414263']);
  assert.ok(!record('lipa-red-cross').listedForMunicipalityIds.includes('san-jose'));
  assert.ok(!numbers('lipa-red-cross').includes('+639228635122'));
  assert.deepEqual(directory.reviewQueue, []);
});

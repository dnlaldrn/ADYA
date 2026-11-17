import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import catalog from '../../data/preparedness/guides.json' with { type: 'json' };

const packet = readFileSync(new URL('../../docs/preparedness/content-review.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const hazards = ['flood', 'landslide', 'surge'];
const phases = ['prepare', 'worsening', 'during', 'after'];
const languages = ['en', 'fil'];
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
function dateOnly(value) {
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10), value);
  assert.ok(value <= today);
}

test('catalog covers all 24 source-referenced guide variants', () => {
  assert.equal(catalog.guides.length, 24, 'Every hazard, phase and language needs instructions. Human approval is recorded separately in docs/preparedness/content-review.md');
  const tuples = new Set(catalog.guides.map(guide => `${guide.hazardId}/${guide.phase}/${guide.language}`));
  assert.equal(tuples.size, 24);
  for (const hazard of hazards) for (const phase of phases) for (const language of languages) assert.ok(tuples.has(`${hazard}/${phase}/${language}`));
});

test('published guide revisions have complete review evidence and source references', () => {
  assert.ok(catalog.version.trim());
  const sourceIds = new Set(catalog.sources.map(source => source.id));
  assert.equal(sourceIds.size, catalog.sources.length);
  for (const guide of catalog.guides) {
    assert.ok(hazards.includes(guide.hazardId));
    assert.ok(phases.includes(guide.phase));
    assert.ok(languages.includes(guide.language));
    assert.ok(guide.revision.trim());
    assert.ok(['agency-text', 'adya-summary', 'adya-translation'].includes(guide.adaptation));
    assert.ok(guide.review.reviewedBy.trim());
    dateOnly(guide.review.reviewedAt);
    const heading = `## ${guide.review.evidenceRef}\n`;
    assert.ok(packet.includes(heading), `Missing evidence heading ${guide.review.evidenceRef}`);
    const evidence = packet.split(heading)[1].split('\n## ')[0];
    for (const value of [guide.revision, guide.hazardId, guide.phase, guide.language, guide.review.reviewedBy, guide.review.reviewedAt]) assert.ok(evidence.includes(value));
    assert.ok(guide.steps.length >= 3 && guide.steps.length <= 6);
    for (const step of guide.steps) {
      assert.ok(step.text.trim());
      assert.ok(step.sourceIds.length > 0);
      for (const id of step.sourceIds) assert.ok(sourceIds.has(id), `Unresolved source ${id}`);
    }
  }
});

test('published sources resolve to recorded official HTTPS hosts and dated sections', () => {
  const hosts = ['www.pagasa.dost.gov.ph', 'www.phivolcs.dost.gov.ph', 'stii.dost.gov.ph'];
  for (const source of catalog.sources) {
    for (const key of ['id', 'title', 'agency', 'section']) assert.ok(source[key].trim());
    const url = new URL(source.url);
    assert.equal(url.protocol, 'https:');
    assert.ok(hosts.includes(url.hostname));
    assert.ok(packet.includes(url.hostname));
    dateOnly(source.accessedAt);
    if (source.publishedAt !== null) dateOnly(source.publishedAt);
    assert.ok(catalog.guides.some(guide => guide.steps.some(step => step.sourceIds.includes(source.id))), 'Only approved, referenced sources belong in the catalog');
  }
});

test('review drafts preserve the food-storage and contamination conditions in both languages', () => {
  for (const condition of [
    'Store food requiring little cooking and refrigeration.',
    'Mag-imbak ng pagkaing kaunti ang pagluluto at pagpapalamig.',
    'Do not consume food or water until checked for floodwater contamination.',
    'Huwag kumain o uminom hangga’t hindi nasusuri kung kontaminado ng baha.',
  ]) assert.ok(packet.includes(condition), `Source condition missing from review draft: ${condition}`);
  for (const tuple of ['flood-prepare-en', 'flood-prepare-fil', 'flood-after-en', 'flood-after-fil']) assert.ok(packet.includes(`${tuple}-r2`));
});

test('nationwide landslide guides retain re-entry and driving conditions in both languages', () => {
  const landslide = catalog.guides.filter(guide => guide.hazardId === 'landslide');
  assert.equal(landslide.length, 8);
  const instructions = (phase, language) => landslide.find(guide => guide.phase === phase && guide.language === language)
    .steps.map(step => `${step.text} ${step.detail}`).join(' ');
  assert.match(instructions('after', 'en'), /foundation damage.*structural engineer.*wait for authorities/);
  assert.match(instructions('after', 'fil'), /structural engineer.*pundasyon.*hintayin ang abiso ng awtoridad/);
  assert.match(instructions('during', 'en'), /Do not cross bridges/);
  assert.match(instructions('during', 'fil'), /Huwag tumawid sa mga tulay/);
  for (const guide of landslide) {
    assert.equal(guide.review.reviewedBy, 'Project owner (conversation approval)');
    assert.equal(guide.review.evidenceRef, `approval-${guide.revision}`);
    for (const step of guide.steps) {
      assert.ok(step.icon && step.detail);
      const source = catalog.sources.find(item => item.id === step.sourceIds[0]);
      assert.equal(new URL(source.url).hostname, 'www.phivolcs.dost.gov.ph');
      assert.match(source.section, /Printed pages? 2[89]/);
    }
  }
});

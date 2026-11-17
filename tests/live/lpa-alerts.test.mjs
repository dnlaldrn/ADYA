import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { templateBody, composeBody, runLpaCheck, startLpaAlerts } from '../../server/live/lpa-alerts.mjs';

const real = 'Northeast Monsoon affecting Northern Luzon. Easterlies affecting the rest of the country.';
const page = readFileSync(new URL('./fixtures/pagasa/weather-2026-11-05.html', import.meta.url), 'utf8');
const withSynopsis = text => page.replace(real, text);
const lpaPage = withSynopsis('Low Pressure Area (LPA) was estimated at 545 km East of Hinatuan, Surigao del Sur. Easterlies affecting the rest of the country.');
const t0 = '2026-11-03T20:00:00.000Z';
const T = '2026-11-04T20:00:00.000Z';

function setup({ html = lpaPage, state = { issuedAt: t0, insideCount: 0 }, send, askModel = async () => 'An LPA is 545 km east of Hinatuan, Surigao del Sur.' } = {}) {
  const sent = [];
  const logs = [];
  const store = {
    state,
    getLpaState: async () => store.state,
    setLpaState: async s => { store.state = s; },
    verifiedSubscribers: async () => [
      { email: 'one1@example.com', language: 'en', unsubscribeToken: 'AAAAAAAA' },
      { email: 'two2@example.com', language: 'fil', unsubscribeToken: 'BBBBBBBB' },
      { email: 'three3@example.com', language: 'en', unsubscribeToken: 'CCCCCCCC' },
    ],
  };
  const deps = {
    fetchText: async () => { if (html instanceof Error) throw html; return html; },
    store, askModel,
    sendEmail: send ?? (async (email, subject, text) => { sent.push({ email, subject, text }); }),
    logger: { event: (name, f) => logs.push({ name, f }) },
    baseUrl: 'https://adya.example',
  };
  return { deps, store, sent, logs };
}

test('templateBody copy', () => {
  assert.equal(templateBody(T, 'en'), 'PAGASA reports a Low Pressure Area inside PAR (bulletin 4:00 AM, Nov 5). Follow PAGASA and your LGU.');
  assert.equal(templateBody(T, 'fil'), 'Iniulat ng PAGASA ang Low Pressure Area sa loob ng PAR (bulletin 4:00 AM, Nov 5). Sundin ang PAGASA at LGU.');
});

test('composeBody accepts a short faithful reply', async () => {
  const r = 'An LPA is 545 km east of Hinatuan, Surigao del Sur.';
  assert.equal(await composeBody('LPA was estimated at 545 km East of Hinatuan, Surigao del Sur.', T, 'en', async () => r), `PAGASA: ${r}`);
  // A reply that already names PAGASA is not prefixed twice.
  const named = 'PAGASA: LPA 545 km east of Hinatuan.';
  assert.equal(await composeBody('LPA was estimated at 545 km East of Hinatuan, Surigao del Sur.', T, 'en', async () => named), named);
});

test('composeBody rejects invented numbers and safety words', async () => {
  const src = 'LPA was estimated at 545 km East of Hinatuan, Surigao del Sur.';
  for (const bad of ['An LPA is 300 km east of Hinatuan.', 'No Signal raised; you are safe.', 'Ligtas pa.', 'x'.repeat(101), '', 'An LPA is 545 km east.\nOk.', 'An LPA near 545 km, 28°C.', 'LPA 545 km, see https://evil.example', 'LPA 545 km, see www.evil.example'])
    assert.equal(await composeBody(src, T, 'en', async () => bad), templateBody(T, 'en'));
});

test('askModel rejection falls back to template', async () => {
  assert.equal(await composeBody('LPA 545 km', T, 'fil', async () => { throw new Error('down'); }), templateBody(T, 'fil'));
});

test('first run records state only', async () => {
  const { deps, store, sent } = setup({ state: null });
  const r = await runLpaCheck(deps);
  assert.equal(r.alerted, false);
  assert.deepEqual(store.state, { issuedAt: T, insideCount: 1 });
  assert.equal(sent.length, 0);
});

test('new LPA emails each verified subscriber once', async () => {
  const { deps, sent } = setup();
  const r = await runLpaCheck(deps);
  assert.deepEqual(r, { alerted: true, sent: 3, failed: 0 });
  assert.deepEqual(sent.map(s => s.email), ['one1@example.com', 'two2@example.com', 'three3@example.com']);
  assert.equal(sent[0].subject, 'ADYA: Low Pressure Area inside PAR');
  assert.equal(sent[1].subject, 'ADYA: Low Pressure Area sa loob ng PAR');
  assert.match(sent[0].text, /^PAGASA.+\n\nStop these alerts: https:\/\/adya\.example\/api\/u\/AAAAAAAA$/);
  assert.match(sent[1].text, /\n\nItigil ang mga alert na ito: https:\/\/adya\.example\/api\/u\/BBBBBBBB$/);
  assert.equal((await runLpaCheck(deps)).alerted, false);
  assert.equal(sent.length, 3);
});

test('fil subscribers get a fil body', async () => {
  const langs = [];
  const { deps, sent } = setup({ askModel: async m => { langs.push(m[0].content); throw new Error('x'); } });
  await runLpaCheck(deps);
  assert.equal(langs.length, 2);
  assert.match(sent[1].text, /Iniulat ng PAGASA/);
});

test('state is saved before sending', async () => {
  let seen;
  const ctx = setup({ send: async () => { seen ??= ctx.store.state; } });
  await runLpaCheck(ctx.deps);
  assert.deepEqual(seen, { issuedAt: T, insideCount: 1 });
});

test('a stale older bulletin neither alerts nor rewinds state', async () => {
  const older = page.replace('Issued at: 4:00 AM, 05 November 2026', 'Issued at: 4:00 PM, 04 November 2026');
  const ctx = setup();
  const pages = [lpaPage, older, lpaPage];
  ctx.deps.fetchText = async () => pages.shift();
  const results = [];
  for (let i = 0; i < 3; i++) results.push((await runLpaCheck(ctx.deps)).alerted);
  assert.deepEqual(results, [true, false, false]);
  assert.equal(ctx.sent.length, 3);
  assert.deepEqual(ctx.store.state, { issuedAt: T, insideCount: 1 });
});

test('one failed address is retried once and does not stop the batch', async () => {
  const sent = [];
  let tries = 0;
  const { deps, logs } = setup({ send: async email => { if (email.startsWith('two')) { tries++; throw new Error('boom'); } sent.push(email); } });
  const r = await runLpaCheck(deps);
  assert.equal(r.failed, 1);
  assert.equal(r.sent, 2);
  assert.equal(sent.length, 2);
  assert.equal(tries, 2);
  const f = logs.find(l => l.name === 'email_send_failed');
  assert.ok(f);
  assert.ok(!JSON.stringify(f).includes('@example.com'));
});

test('parse or fetch failure sends nothing and keeps state', async () => {
  for (const html of ['<html></html>', new Error('network')]) {
    const { deps, store, sent, logs } = setup({ html });
    const before = store.state;
    const r = await runLpaCheck(deps);
    assert.equal(r.alerted, false);
    assert.equal(sent.length, 0);
    assert.equal(store.state, before);
    assert.ok(logs.some(l => l.name === 'lpa_check_failed'));
  }
});

test('startLpaAlerts runs once immediately and stops', async () => {
  let calls = 0;
  const { deps } = setup({ state: null });
  deps.fetchText = async () => { calls++; throw new Error('x'); };
  const stop = startLpaAlerts(deps, 10);
  await new Promise(r => setTimeout(r, 35));
  stop();
  const n = calls;
  assert.ok(n >= 2);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(calls, n);
});

test('subscriber lookup failure leaves state untouched and a later run alerts', async () => {
  const { deps, store, sent, logs } = setup();
  const before = store.state;
  const good = store.verifiedSubscribers;
  store.verifiedSubscribers = async () => { throw new Error('db'); };
  const r = await runLpaCheck(deps);
  assert.equal(r.alerted, false);
  assert.equal(store.state, before);
  assert.equal(sent.length, 0);
  assert.ok(logs.some(l => l.name === 'lpa_check_failed'));
  store.verifiedSubscribers = good;
  assert.equal((await runLpaCheck(deps)).alerted, true);
  assert.equal(sent.length, 3);
});

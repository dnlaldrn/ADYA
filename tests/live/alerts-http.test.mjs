import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withServer } from '../hazards/http.test.mjs';
import { createLogger } from '../../server/http/logging.mjs';

function fakeStore({ requestResult, verifyResult } = {}) {
  const codes = new Map(); // email -> { hash, language }
  const subs = new Map(); // email -> { token, language }
  return {
    subs,
    async requestCode(email, codeHash, language) {
      if (requestResult) return requestResult;
      codes.set(email, { hash: codeHash, language });
      return 'ok';
    },
    async verifyCode(email, codeHash, token) {
      if (verifyResult) return verifyResult;
      const row = codes.get(email);
      if (!row || row.hash !== codeHash) return 'invalid';
      codes.delete(email);
      subs.set(email, { token, language: row.language });
      return 'ok';
    },
    async unsubscribe(token) {
      for (const [e, s] of subs) if (s.token === token) subs.delete(e);
    },
  };
}

function setup(storeOpts) {
  const mail = [];
  const entries = [];
  const alertStore = fakeStore(storeOpts);
  return {
    mail,
    entries,
    alertStore,
    deps: {
      store: {},
      alertStore,
      sendEmail: async (to, subject, text) => { mail.push({ to, subject, text }); },
      logger: createLogger((e) => entries.push(e)),
    },
  };
}

const post = (base, path, body) =>
  fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('subscribe normalizes and emails a code', async () => {
  const { deps, mail } = setup();
  await withServer(deps, async (base) => {
    const res = await post(base, '/api/alerts/subscribe', { email: ' Juan@Example.com ', language: 'fil' });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(mail.length, 1);
    assert.equal(mail[0].to, 'juan@example.com');
    assert.match(mail[0].subject, /^ADYA code: \d{6}$/);
    assert.match(mail[0].text, /^Ang iyong ADYA code ay \d{6}\. Valid ito sa loob ng 10 minuto\./);
  });
});

test('subscribe rejects bad input, rate limits, and reports a full list', async () => {
  const { deps } = setup();
  await withServer(deps, async (base) => {
    assert.equal((await post(base, '/api/alerts/subscribe', { email: 'juan', language: 'en' })).status, 400);
    assert.equal((await post(base, '/api/alerts/subscribe', { email: 'juan@example.com', language: 'es' })).status, 400);
  });
  for (const [requestResult, status, code] of [['rate_limited', 429, 'rate_limited'], ['full', 409, 'alerts_full']]) {
    const s = setup({ requestResult });
    await withServer(s.deps, async (base) => {
      const res = await post(base, '/api/alerts/subscribe', { email: 'juan@example.com', language: 'en' });
      assert.equal(res.status, status);
      assert.equal((await res.json()).error.code, code);
      assert.equal(s.mail.length, 0);
    });
  }
});

test('email failure returns 503 email_failed', async () => {
  const { deps } = setup();
  deps.sendEmail = async () => { throw new Error('boom'); };
  await withServer(deps, async (base) => {
    const res = await post(base, '/api/alerts/subscribe', { email: 'juan@example.com', language: 'en' });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error.code, 'email_failed');
  });
});

test('same response for existing subscriber', async () => {
  const { deps, alertStore } = setup();
  alertStore.subs.set('juan@example.com', { token: 'abcdefgh', language: 'en' });
  await withServer(deps, async (base) => {
    const res = await post(base, '/api/alerts/subscribe', { email: 'juan@example.com', language: 'en' });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  });
});

test('verify accepts the emailed code and rejects others', async () => {
  const { deps, mail, alertStore } = setup();
  await withServer(deps, async (base) => {
    await post(base, '/api/alerts/subscribe', { email: 'juan@example.com', language: 'en' });
    const code = mail[0].subject.match(/\d{6}/)[0];
    const wrong = code === '000000' ? '111111' : '000000';
    const bad = await post(base, '/api/alerts/verify', { email: 'juan@example.com', code: wrong });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error.code, 'invalid_code');
    const ok = await post(base, '/api/alerts/verify', { email: 'Juan@example.com', code });
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { ok: true });
    assert.match(alertStore.subs.get('juan@example.com').token, /^[A-Za-z0-9_-]{8}$/);
  });
});

test('verify reports a list that filled up meanwhile', async () => {
  const { deps } = setup({ verifyResult: 'full' });
  await withServer(deps, async (base) => {
    const res = await post(base, '/api/alerts/verify', { email: 'juan@example.com', code: '123456' });
    assert.equal(res.status, 409);
    assert.equal((await res.json()).error.code, 'alerts_full');
  });
});

test('unsubscribe link only asks; the POST removes the row', async () => {
  const { deps, alertStore } = setup();
  alertStore.subs.set('juan@example.com', { token: 'abcd_-12', language: 'en' });
  await withServer(deps, async (base) => {
    const ask = await fetch(`${base}/api/u/abcd_-12`);
    assert.equal(ask.status, 200);
    assert.ok(ask.headers.get('content-type').startsWith('text/html'));
    assert.match(await ask.text(), /<form method="post">/);
    assert.equal(alertStore.subs.size, 1); // a link scanner's GET must not unsubscribe
    const res = await fetch(`${base}/api/u/abcd_-12`, { method: 'POST' });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /unsubscribed/);
    assert.equal(alertStore.subs.size, 0);
    for (const suffix of ['?x=1', '/']) {
      alertStore.subs.set('juan@example.com', { token: 'abcd_-12', language: 'en' });
      assert.equal((await fetch(`${base}/api/u/abcd_-12${suffix}`, { method: 'POST' })).status, 200);
      assert.equal(alertStore.subs.size, 0, suffix);
    }
    const bad = await fetch(`${base}/api/u/bad`, { method: 'POST' });
    assert.equal(bad.status, 200);
    assert.match(await bad.text(), /unsubscribed/);
  });
});

test('no alerts configured returns 503', async () => {
  await withServer({ store: {} }, async (base) => {
    const res = await post(base, '/api/alerts/subscribe', { email: 'juan@example.com', language: 'en' });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error.code, 'alerts_unavailable');
  });
});

test('logs never contain the address', async () => {
  const { deps, entries, mail } = setup();
  deps.sendEmail = async (to) => { mail.push(to); if (mail.length === 2) throw new Error(to); };
  await withServer(deps, async (base) => {
    await post(base, '/api/alerts/subscribe', { email: 'juan@example.com', language: 'en' });
    await post(base, '/api/alerts/subscribe', { email: 'juan@example.com', language: 'en' });
    await post(base, '/api/alerts/subscribe', { email: 'juan', language: 'en' });
    await post(base, '/api/alerts/verify', { email: 'juan@example.com', code: '000000' });
    await fetch(`${base}/api/u/abcdefgh`, { method: 'POST' });
  });
  assert.ok(entries.some(e => JSON.stringify(e).includes('email_send_failed')));
  assert.ok(!JSON.stringify(entries).includes('juan'));
});

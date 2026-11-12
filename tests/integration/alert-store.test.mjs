import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { createAlertStore } from '../../server/alerts/store.mjs';
if (!process.env.TEST_DATABASE_URL) throw new Error('Required TEST_DATABASE_URL is absent; PostGIS integration is blocked');
const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
const store = createAlertStore(pool);
const now = new Date('2026-11-05T00:00:00Z');
const min = (n) => new Date(now.getTime() + n * 60000);
const email = 'juan@example.com';
before(async () => {
  await pool.query(await readFile(new URL('../../server/db/migrations/002-lpa-alerts.sql', import.meta.url), 'utf8'));
});
const reset = () => pool.query('TRUNCATE email_subscribers, email_codes, lpa_state');
after(() => pool.end());

test('rate limit', async () => {
  await reset();
  for (let i = 0; i < 3; i++) assert.equal(await store.requestCode(email, 'h', 'fil', now), 'ok');
  assert.equal(await store.requestCode(email, 'h', 'fil', now), 'rate_limited');
  assert.equal(await store.requestCode(email, 'h', 'fil', min(61)), 'ok');
});
test('verify', async () => {
  await reset();
  await store.requestCode(email, 'good', 'fil', now);
  assert.equal(await store.verifyCode(email, 'bad', 'tok12345', now), 'invalid');
  assert.equal(await store.verifyCode(email, 'good', 'tok12345', now), 'ok');
  assert.deepEqual(await store.verifiedSubscribers(), [{ email, language: 'fil', unsubscribeToken: 'tok12345' }]);
  assert.equal(await store.verifyCode(email, 'good', 'tok12345', now), 'invalid'); // spent code is dead
});
test('attempt limit', async () => {
  await reset();
  await store.requestCode(email, 'good', 'en', now);
  for (let i = 0; i < 5; i++) assert.equal(await store.verifyCode(email, 'bad', 't', now), 'invalid');
  assert.equal(await store.verifyCode(email, 'good', 't', now), 'invalid');
});
test('expiry', async () => {
  await reset();
  await store.requestCode(email, 'good', 'en', now);
  assert.equal(await store.verifyCode(email, 'good', 't', min(11)), 'invalid');
});
test('unsubscribe', async () => {
  await reset();
  await store.requestCode(email, 'good', 'en', now);
  await store.verifyCode(email, 'good', 'tok12345', now);
  await store.unsubscribe('unknown');
  assert.equal((await store.verifiedSubscribers()).length, 1);
  await store.unsubscribe('tok12345');
  assert.equal((await store.verifiedSubscribers()).length, 0);
});
test('lpa state', async () => {
  await reset();
  assert.equal(await store.getLpaState(), null);
  await store.setLpaState({ issuedAt: '2026-11-05T01:00:00.000Z', insideCount: 1 });
  await store.setLpaState({ issuedAt: '2026-11-05T02:00:00.000Z', insideCount: 2 });
  assert.deepEqual(await store.getLpaState(), { issuedAt: '2026-11-05T02:00:00.000Z', insideCount: 2 });
});
test('concurrent requestCode respects the hourly limit', async () => {
  await reset();
  const r = await Promise.all(Array.from({ length: 5 }, () => store.requestCode(email, 'h', 'en', now)));
  assert.equal(r.filter((x) => x === 'ok').length, 3);
  assert.equal(r.filter((x) => x === 'rate_limited').length, 2);
});
test('dead newest code does not revive older codes', async () => {
  await reset();
  await store.requestCode(email, 'A', 'en', now);
  await store.requestCode(email, 'B', 'en', min(1));
  for (let i = 0; i < 5; i++) assert.equal(await store.verifyCode(email, 'bad', 't', min(2)), 'invalid');
  assert.equal(await store.verifyCode(email, 'A', 't', min(2)), 'invalid');
  assert.equal(await store.verifyCode(email, 'B', 't', min(2)), 'invalid');
});
test('re-verify keeps the unsubscribe token', async () => {
  await reset();
  await store.requestCode(email, 'a', 'en', now);
  assert.equal(await store.verifyCode(email, 'a', 'tokFIRST', now), 'ok');
  await store.requestCode(email, 'b', 'fil', min(1));
  assert.equal(await store.verifyCode(email, 'b', 'tokSECND', min(1)), 'ok');
  assert.deepEqual(await store.verifiedSubscribers(), [{ email, language: 'fil', unsubscribeToken: 'tokFIRST' }]);
});
test('requestCode purges codes older than a day for all addresses', async () => {
  await reset();
  await store.requestCode('a@example.com', 'h', 'en', now);
  await store.requestCode('b@example.com', 'h', 'en', min(30));
  await store.requestCode(email, 'h', 'en', min(1441));
  const { rows } = await pool.query('SELECT email FROM email_codes ORDER BY email');
  assert.deepEqual(rows.map((r) => r.email), ['b@example.com', email]);
});
test('global daily cap across addresses, spent codes included', async () => {
  await reset();
  const capped = createAlertStore(pool, { globalDailyCap: 3 });
  const r = await Promise.all(Array.from({ length: 5 }, (_, i) => capped.requestCode(`u${i}@example.com`, 'h', 'en', now)));
  assert.equal(r.filter((x) => x === 'ok').length, 3);
  const winner = `u${r.indexOf('ok')}@example.com`;
  assert.equal(await capped.verifyCode(winner, 'h', 'tok12345', now), 'ok');
  assert.equal(await capped.requestCode(email, 'h', 'en', min(61)), 'rate_limited');
  assert.equal(await capped.requestCode(email, 'h', 'en', min(1441)), 'ok');
});
test('subscriber cap blocks new addresses but not re-verify', async () => {
  await reset();
  const capped = createAlertStore(pool, { maxSubscribers: 1 });
  await capped.requestCode(email, 'a', 'en', now);
  await capped.requestCode('other@example.com', 'b', 'en', now); // asked before the list filled
  assert.equal(await capped.verifyCode(email, 'a', 'tok12345', now), 'ok');
  assert.equal(await capped.verifyCode('other@example.com', 'b', 'tokOTHER', now), 'full');
  assert.equal(await capped.requestCode('new@example.com', 'c', 'en', now), 'full');
  assert.equal(await capped.requestCode(email, 'd', 'fil', min(1)), 'ok');
  assert.equal(await capped.verifyCode(email, 'd', 'tokAGAIN', min(1)), 'ok');
  assert.deepEqual(await capped.verifiedSubscribers(), [{ email, language: 'fil', unsubscribeToken: 'tok12345' }]);
});

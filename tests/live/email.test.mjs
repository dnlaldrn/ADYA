import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail, createBrevoSender, emailSenderFromEnv, toHtml } from '../../server/live/email.mjs';

test('normalizeEmail trims and lowercases valid addresses and rejects the rest', () => {
  assert.equal(normalizeEmail('  Juan.Dela-Cruz+lpa@Gmail.COM '), 'juan.dela-cruz+lpa@gmail.com');
  for (const bad of ['juan', 'juan@', '@gmail.com', 'juan@gmail', 'ju an@gmail.com', 'a@b@c.com', `${'a'.repeat(250)}@x.co`, null, 42])
    assert.equal(normalizeEmail(bad), null, String(bad));
});

test('sendEmail posts JSON to Brevo with text and escaped HTML', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 201 }; };
  await createBrevoSender({ apiKey: 'k', sender: 'adya@example.com', fetchImpl })('juan@example.com', 'Subj', 'A <b> & 1\n\nStop: https://adya.example/api/u/AAAAAAAA');
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['api-key'], 'k');
  assert.ok(calls[0].init.signal);
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    sender: { name: 'ADYA', email: 'adya@example.com' },
    to: [{ email: 'juan@example.com' }],
    subject: 'Subj',
    textContent: 'A <b> & 1\n\nStop: https://adya.example/api/u/AAAAAAAA',
    htmlContent: 'A &lt;b&gt; &amp; 1<br><br>Stop: <a href="https://adya.example/api/u/AAAAAAAA">https://adya.example/api/u/AAAAAAAA</a>',
  });
});

test('toHtml cannot be broken out of with quotes in a link', () => {
  assert.equal(toHtml('https://x.example/"onmouseover=1'), '<a href="https://x.example/&quot;onmouseover=1">https://x.example/&quot;onmouseover=1</a>');
});

test('sendEmail throws on failure without leaking the address', async () => {
  const send = createBrevoSender({ apiKey: 'k', sender: 's@x.co', fetchImpl: async () => ({ ok: false, status: 400 }) });
  await assert.rejects(send('juan@example.com', 's', 't'), err => !/juan/.test(err.message));
  const net = createBrevoSender({ apiKey: 'k', sender: 's@x.co', fetchImpl: async () => { throw new Error('boom juan@example.com'); } });
  await assert.rejects(net('juan@example.com', 's', 't'), err => !/juan/.test(err.message) && err.cause instanceof Error);
});

test('emailSenderFromEnv needs both the key and the sender', () => {
  assert.equal(typeof emailSenderFromEnv({ BREVO_API_KEY: 'k', BREVO_SENDER: 's@x.co' }), 'function');
  assert.equal(emailSenderFromEnv({ BREVO_API_KEY: 'k' }), null);
  assert.equal(emailSenderFromEnv({}), null);
});

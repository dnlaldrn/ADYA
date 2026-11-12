// LPA email alert demo: runs the real alert loop once against mock PAGASA data.
// Dry run by default (prints the emails). `--send` emails the addresses in subscribers.json through Brevo.
import { readFile } from 'node:fs/promises';
import { runLpaCheck } from '../../server/live/lpa-alerts.mjs';
import { normalizeEmail, emailSenderFromEnv } from '../../server/live/email.mjs';
import { askOllama } from '../../server/http/app.mjs';

const here = path => new URL(path, import.meta.url);
const send = process.argv.includes('--send');

const subscribers = JSON.parse(await readFile(here('./subscribers.json'), 'utf8')).map(({ email, language }, i) => {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.endsWith('@example.com')) throw new Error(`subscribers.json entry ${i + 1}: "${email}" is not a real email address. Replace it with one you own (see scripts/lpa-demo/README.md).`);
  if (!['en', 'fil'].includes(language)) throw new Error(`subscribers.json entry ${i + 1}: language must be "en" or "fil".`);
  return { email: normalized, language, unsubscribeToken: 'demo1234' };
});

const sender = send && emailSenderFromEnv(process.env);
if (send && !sender) throw new Error('--send needs BREVO_API_KEY and BREVO_SENDER (see scripts/lpa-demo/README.md).');
const sendEmail = send
  ? sender
  : async (email, subject, text) => console.log(`\n[DRY RUN] To ${email}\nSubject: ${subject}\n\n${text}`);

// Previous bulletin had no LPA inside PAR, so the mock bulletin counts as a new LPA.
let state = { issuedAt: '2026-11-04T20:00:00.000Z', insideCount: 0 };
const store = {
  getLpaState: async () => state,
  setLpaState: async next => { state = next; },
  verifiedSubscribers: async () => subscribers,
};

const mock = await readFile(here('./mock-weather-lpa.html'), 'utf8');
const result = await runLpaCheck({
  fetchText: async () => mock,
  store,
  askModel: askOllama, // without Ollama running, the fixed template is used
  sendEmail,
  logger: { event: name => console.log(`[log] ${name}`) },
  baseUrl: process.env.PUBLIC_BASE_URL || 'http://localhost:5173',
});
console.log(`\nResult: ${JSON.stringify(result)}${send ? '' : ' (dry run, nothing sent)'}`);

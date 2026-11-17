# ADYA LPA Email Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Status (2026-11-08):** Tasks 1–6 are implemented. The feature was first built for SMS and then switched to email through Brevo's free plan; this plan describes the email version as built. Task 7 (pre-launch checks) is still open.

**Goal:** Email verified ADYA subscribers once when PAGASA's Daily Weather synopsis reports a new Low Pressure Area inside PAR, on Brevo's free plan.

**Architecture:** A pure parser reads the PAGASA `/weather` synopsis and a pure decision compares it with the last stored bulletin. A 30-minute loop in the API process saves state, has the local model word the email body (code-checked, template fallback), and sends through one Brevo function. Residents subscribe through a header dialog with a 6-digit emailed code. Subscribers, codes and state live in three Postgres tables that the API role may write. Caps keep one alert plus a day's codes inside Brevo's 300 emails a day.

**Tech Stack:** Node ESM (`node:http`, `node:test`, `node:crypto`), `pg`, React + Vite, Playwright, Brevo transactional email HTTP API (plain `fetch`), Ollama (existing `askOllama`).

**Spec:** `docs/superpowers/specs/2026-11-05-adya-lpa-email-alerts-design.md`

## Global Constraints

- **No commits.** The user handles all git commits. Every task ends by listing the changed files, not by committing.
- App name in all user-facing copy and emails: `ADYA` (never "SAGIP").
- A fetch or parse failure is never "no LPA": send nothing, leave state untouched.
- State is written **before** sending; nobody is emailed twice for one bulletin.
- Email addresses, codes and tokens never appear in logs. `createLogger` only emits allow-listed event names.
- Email input is trimmed and lowercased; at most 254 characters, exactly one `@`, no spaces, a dot in the domain.
- Codes: 6 digits, stored as SHA-256 hash of `email:code`, expire after 10 minutes, at most 3 per address per hour, dead after 5 wrong tries.
- Free-tier caps: at most 50 codes a day across all addresses and at most 250 subscribers (250 + 50 = 300, Brevo's daily limit).
- Unsubscribe link: `<PUBLIC_BASE_URL>/api/u/<token>` with an 8-character base64url token. GET only shows a confirm page; POST deletes. (Caddy only forwards `/api/*`.)
- Alert email text is always `<body>\n\n<Stop label>: <link>`, built by code. The model writes at most the body.
- Alerts run only when `LPA_ALERTS_ENABLED=true` and `BREVO_API_KEY`, `BREVO_SENDER`, `PUBLIC_BASE_URL` are set.
- No new npm dependencies.

## Review Focus

1. **PAGASA changes the page layout** (heading renamed, "Issued at" missing): parser throws, the loop logs `lpa_check_failed`, no email. Tests in Task 1 (`throws on missing synopsis`) and Task 5 (`parse or fetch failure sends nothing and keeps state`).
2. **A bulletin where the LPA count drops then rises** (LPA leaves, a new one forms): the rise alerts again. Test in Task 1 (`shouldAlert` cases include 1→0→1).
3. **A model reply that invents a number, says "safe", or contains a link**: the template is used. Test in Task 5 (`composeBody rejects invented numbers and safety words`).
4. **Same address requests codes repeatedly / guesses codes / many addresses burn the daily budget**: 4th request in an hour is 429; 6th guess fails even with the right code; the 51st code of the day is 429. Tests in Task 3 (store) and Task 4 (HTTP).
5. **The list fills up**: new addresses get 409 `alerts_full` at subscribe and at verify; existing subscribers can still re-verify. Test in Task 3 (`subscriber cap blocks new addresses but not re-verify`).
6. **A link scanner opens the unsubscribe link**: nothing is deleted until the button POSTs. Test in Task 4 (`unsubscribe link only asks; the POST removes the row`).
7. **Ollama down or slow during an alert**: template body, alert still goes out. Test in Task 5 (`askModel rejection falls back to template`).

---

### Task 1: Synopsis parser and alert decision ✅

**Files:**
- Create: `server/live/lpa.mjs`
- Create: `tests/live/fixtures/pagasa/weather-2026-11-05.html`
- Test: `tests/live/lpa.test.mjs`

**Interfaces:**
- Produces:
  - `export const weatherUrl = 'https://www.pagasa.dost.gov.ph/weather'`
  - `parseSynopsis(html: string) -> { issuedAt: string /* ISO UTC */, synopsis: string, lpas: { text: string, insidePar: boolean }[] }` — throws `Error` when the Synopsis or "Issued at" label is missing/unparseable.
  - `insideCount(parsed) -> number`
  - `isNewer(previous, current) -> boolean` — `previous` is `null` or the bulletin is strictly newer.
  - `shouldAlert(previous: { issuedAt: string, insideCount: number } | null, current: { issuedAt: string, insideCount: number }) -> boolean`

- [x] **Step 1: Save the fixture**

Run: `curl -s https://www.pagasa.dost.gov.ph/weather -o tests/live/fixtures/pagasa/weather-2026-11-05.html`

- [x] **Step 2: Write the failing tests**

Hand-written cases replace the real synopsis inside the fixture, so they keep PAGASA's markup:

```js
const real = 'Northeast Monsoon affecting Northern Luzon. Easterlies affecting the rest of the country.';
const page = readFileSync(new URL('./fixtures/pagasa/weather-2026-11-05.html', import.meta.url), 'utf8');
const withSynopsis = text => page.replace(real, text);
```

- `parses the real page`: `issuedAt === '2026-11-04T20:00:00.000Z'`, `synopsis === real`, `lpas` deepEqual `[]`.
- `LPA inside PAR`: `'Low Pressure Area (LPA) was estimated at 545 km East of Hinatuan, Surigao del Sur. …'` → one LPA, `insidePar: true`.
- `LPA outside PAR`: `'The LPA was estimated at 1,450 km East of Eastern Visayas (outside PAR).'` → `insidePar: false`.
- `two LPAs`: one inside, one `(outside PAR)` → `insideCount === 1`.
- `"LPA" only as a whole word`: `'HELPAID notice.'` → no LPA.
- `throws on missing synopsis`: maintenance page throws; so does the fixture without the "Issued at" label.
- `shouldAlert`: `(null, {…,1})` false; same issuedAt false; `({t1,0},{t2,1})` true; `({t1,1},{t2,1})` false; `({t1,1},{t2,2})` true; `({t1,1},{t2,0})` false then `({t2,0},{t3,1})` true; an older issuedAt never alerts.

- [x] **Step 3: Run tests to verify they fail** — `node --test tests/live/lpa.test.mjs`, module not found.

- [x] **Step 4: Implement `server/live/lpa.mjs`**

"Issued at: 4:00 AM, 05 November 2026" is Asia/Manila (UTC+8, no DST): build the ISO time from those parts minus 8 hours. An LPA is a sentence that mentions LPA/Low Pressure Area and gives a position; `insidePar` is false when it (or a following "It/This … outside PAR" sentence) says outside PAR.

- [x] **Step 5: Run tests to verify they pass** — `node --test tests/live/lpa.test.mjs`.

- [x] **Step 6: Report changed files** (user commits)

---

### Task 2: Email validation and Brevo sender ✅

**Files:**
- Create: `server/live/email.mjs`
- Test: `tests/live/email.test.mjs`

**Interfaces:**
- Produces:
  - `normalizeEmail(input: unknown) -> string | null` — trimmed, lowercased address, or `null`.
  - `toHtml(text: string) -> string` — escaped HTML, URLs as links, newlines as `<br>`.
  - `createBrevoSender({ apiKey: string, sender: string, fetchImpl = fetch }) -> sendEmail(to: string, subject: string, text: string) -> Promise<void>` — throws on non-2xx or network error.
  - `emailSenderFromEnv(env) -> sendEmail | null` — needs both `BREVO_API_KEY` and `BREVO_SENDER`.

- [x] **Step 1: Write the failing tests**

- `normalizeEmail`: `'  Juan.Dela-Cruz+lpa@Gmail.COM '` → `'juan.dela-cruz+lpa@gmail.com'`. `'juan'`, `'juan@'`, `'@gmail.com'`, `'juan@gmail'`, `'ju an@gmail.com'`, `'a@b@c.com'`, a 255+ character address, `null`, `42` → `null`.
- `sendEmail posts JSON to Brevo`: fake `fetchImpl` records the call. URL `'https://api.brevo.com/v3/smtp/email'`, method `POST`, header `api-key`, a timeout signal, body `{ sender: { name: 'ADYA', email }, to: [{ email }], subject, textContent, htmlContent }` with escaped HTML and a clickable link.
- `toHtml cannot be broken out of with quotes in a link`.
- `sendEmail throws on failure without leaking the address`: non-2xx and network errors both reject; message never contains the address; network error kept as `cause`.
- `emailSenderFromEnv needs both the key and the sender`.

- [x] **Step 2: Run tests to verify they fail** — `node --test tests/live/email.test.mjs`, module not found.

- [x] **Step 3: Implement `server/live/email.mjs`**

Use `AbortSignal.timeout(15000)`. Brevo requires `htmlContent` when no template is used, so send both text and `toHtml(text)`. Brevo rejects standard headers, so no `List-Unsubscribe` header.

- [x] **Step 4: Run tests to verify they pass** — `node --test tests/live/email.test.mjs`.

- [x] **Step 5: Report changed files** (user commits)

---

### Task 3: Migration and alert store ✅

**Files:**
- Create: `server/db/migrations/002-lpa-alerts.sql`
- Modify: `server/db/migrate.mjs` (apply 002 after 001; extend grants)
- Create: `server/alerts/store.mjs`
- Test: `tests/integration/alert-store.test.mjs`

**Interfaces:**
- Produces `createAlertStore(pool, { globalDailyCap = 50, maxSubscribers = 250 } = {}) ->`
  - `requestCode(email, codeHash, language, now: Date) -> Promise<'ok' | 'rate_limited' | 'full'>` — `full` when 250 subscribers exist and this address is not one; `rate_limited` when this address has 3 codes in the last hour or all addresses have 50 codes in the last day; otherwise inserts with `language` and `expires_at = now + 10 min`. Deletes codes older than a day.
  - `verifyCode(email, codeHash, token, now: Date) -> Promise<'ok' | 'invalid' | 'full'>` — looks at the newest unexpired code with `attempts < 5`. Match and room → upsert subscriber (re-verify keeps the existing token), mark that address's codes dead (`attempts = 5`, kept for the daily count). Match but full → `full`. No match → increment `attempts` on the newest code.
  - `unsubscribe(token) -> Promise<void>` — deletes the row.
  - `verifiedSubscribers() -> Promise<{ email, language, unsubscribeToken }[]>`
  - `getLpaState() -> Promise<{ issuedAt: string, insideCount: number } | null>`
  - `setLpaState({ issuedAt, insideCount }) -> Promise<void>`

- [x] **Step 1: Write `002-lpa-alerts.sql`**

`email_subscribers`, `email_codes` (with `language`), `lpa_state` (one row via `id boolean primary key default true check (id)`), all `CREATE TABLE IF NOT EXISTS`. Index `email_codes(email, created_at)`.

- [x] **Step 2: Extend `migrate.mjs`**

After 001, run 002. Grant `SELECT, INSERT, UPDATE, DELETE ON email_subscribers, email_codes, lpa_state TO adya_api`.

- [x] **Step 3: Write the failing integration test**

Throws without `TEST_DATABASE_URL`. `before`: run the 002 SQL; each test truncates `email_subscribers, email_codes, lpa_state`. Tests: `rate limit`, `verify` (spent code is dead), `attempt limit`, `expiry`, `unsubscribe`, `lpa state`, `concurrent requestCode respects the hourly limit`, `dead newest code does not revive older codes`, `re-verify keeps the unsubscribe token`, `requestCode purges codes older than a day for all addresses`, `global daily cap across addresses, spent codes included`, `subscriber cap blocks new addresses but not re-verify`.

- [x] **Step 4: Run it to verify it fails**

With the SAGIP database running (`docker compose -f deploy/compose.yaml --env-file .env up -d --wait db`), from the host: `TEST_DATABASE_URL=<TEST_DATABASE_URL from .env with host db:5432 replaced by 127.0.0.1:5433> node --test tests/integration/alert-store.test.mjs`.

- [x] **Step 5: Implement `server/alerts/store.mjs`**

Parameterized queries only. `requestCode` and `verifyCode` run in a transaction under one advisory lock (`pg_advisory_xact_lock(hashtext('adya_email_alerts'))`) so neither cap can be raced past.

- [x] **Step 6: Run it to verify it passes** — same command, 12 tests pass.

- [x] **Step 7: Report changed files** (user commits)

---

### Task 4: Subscribe, verify and unsubscribe endpoints ✅

**Files:**
- Modify: `server/http/app.mjs` (new deps + routes, before the final 404)
- Modify: `server/http/logging.mjs` (allow `lpa_check_failed`, `lpa_alert_sent`, `email_send_failed`)
- Test: `tests/live/alerts-http.test.mjs`

**Interfaces:**
- Consumes: `normalizeEmail`, `sendEmail` signature (Task 2); `createAlertStore` methods (Task 3).
- Produces: `createApp({ …, alertStore, sendEmail, now = () => new Date() })`. Routes return 503 `alerts_unavailable` when `alertStore` or `sendEmail` is missing.
  - `POST /api/alerts/subscribe {email, language}` → 200 `{ ok: true }`; 400 `invalid_params`; 409 `alerts_full`; 429 `rate_limited`; 503 `email_failed` if sending throws (logs `email_send_failed`). Code: `crypto.randomInt(0, 1e6)` zero-padded to 6. Email: subject en `Your ADYA code: <code>` / fil `ADYA code: <code>`; body says the code is valid for 10 minutes and to ignore the email if they didn't sign up.
  - `POST /api/alerts/verify {email, code}` → 200, 400 `invalid_code`, or 409 `alerts_full`. Token: `randomBytes(6).toString('base64url')`.
  - `GET /api/u/<token>` → 200 `text/html` confirm page with `<form method="post">` and an Unsubscribe button. Deletes nothing.
  - `POST /api/u/<token>` → deletes the subscriber when the token matches `^[A-Za-z0-9_-]{8}$`; always 200 "You're unsubscribed from ADYA LPA alerts" page.

- [x] **Step 1: Write the failing tests**

`withServer` from `tests/hazards/http.test.mjs`, an in-memory fake store, a fake `sendEmail` recording `{ to, subject, text }`.
- `subscribe normalizes and emails a code`: `' Juan@Example.com '`, `fil` → one email to `juan@example.com` with subject `ADYA code: <6 digits>`.
- `subscribe rejects bad input, rate limits, and reports a full list`: 400, 429, 409 — and no email sent for 429/409.
- `email failure returns 503 email_failed`.
- `same response for existing subscriber`.
- `verify accepts the emailed code and rejects others`.
- `verify reports a list that filled up meanwhile` → 409.
- `unsubscribe link only asks; the POST removes the row` (also with `?x=1` and trailing `/`; bad token → same page).
- `no alerts configured returns 503`.
- `logs never contain the address`.

- [x] **Step 2: Run tests to verify they fail** — `node --test tests/live/alerts-http.test.mjs`.

- [x] **Step 3: Implement routes in `server/http/app.mjs`** — existing `readBody` and `reply`; bad JSON flows through `ContractError` → 400.

- [x] **Step 4: Run tests to verify they pass** — `node --test tests/live/alerts-http.test.mjs tests/hazards/http.test.mjs`.

- [x] **Step 5: Report changed files** (user commits)

---

### Task 5: Alert loop and server wiring ✅

**Files:**
- Create: `server/live/lpa-alerts.mjs`
- Modify: `server/http/app.mjs` (export `askOllama`)
- Modify: `server/index.mjs` (create alert store + sender, pass to `createApp`, start/stop loop)
- Modify: `.env.example`, `deploy/compose.yaml`
- Test: `tests/live/lpa-alerts.test.mjs`

**Interfaces:**
- Consumes: `weatherUrl`, `parseSynopsis`, `insideCount`, `shouldAlert`, `isNewer` (Task 1); `sendEmail` (Task 2); store `getLpaState`, `setLpaState`, `verifiedSubscribers` (Task 3); `fetchText` from `server/live/cache.mjs`; `askOllama`.
- Produces:
  - `templateBody(issuedAt, language) -> string` — time/date in Asia/Manila like `4:00 AM, Nov 5`.
  - `composeBody(lpaText, issuedAt, language, askModel) -> Promise<string>`
  - `runLpaCheck({ fetchText, store, askModel, sendEmail, logger, baseUrl }) -> Promise<{ alerted, sent, failed }>` — body from the **last** inside-PAR LPA sentence; one `composeBody` call per language.
  - `startLpaAlerts(deps, intervalMs = 30 * 60e3) -> stop` — runs once immediately, then on the interval; errors are logged, never crash the process.

- [x] **Step 1: Write the failing tests**

Fakes: fixture HTML with a chosen synopsis, an in-memory store with three subscribers (`one1@`, `two2@` in Filipino, `three3@example.com`), a `sendEmail` recorder, a logger sink.
- `templateBody copy` (en and fil).
- `composeBody accepts a short faithful reply` (prefixed `PAGASA: ` unless it already names PAGASA).
- `composeBody rejects invented numbers and safety words`: invented number, "Signal"/"safe", "Ligtas", 101 characters, empty, newline, `°`, a `https://` link, a `www.` link → template.
- `askModel rejection falls back to template`.
- `first run records state only`.
- `new LPA emails each verified subscriber once`: subjects per language; text `^PAGASA.+\n\nStop these alerts: https://adya.example/api/u/AAAAAAAA$` (fil: `Itigil ang mga alert na ito: …`); a second run sends nothing.
- `fil subscribers get a fil body`.
- `state is saved before sending`.
- `a stale older bulletin neither alerts nor rewinds state`.
- `one failed address is retried once and does not stop the batch`: 2 tries, `failed: 1`, `email_send_failed` logged without the address.
- `parse or fetch failure sends nothing and keeps state`.
- `startLpaAlerts runs once immediately and stops`.
- `subscriber lookup failure leaves state untouched and a later run alerts`.

- [x] **Step 2: Run tests to verify they fail** — `node --test tests/live/lpa-alerts.test.mjs`.

- [x] **Step 3: Implement `server/live/lpa-alerts.mjs`**

Model prompt (system): `Rewrite this PAGASA weather sentence as one short plain sentence in <English|Filipino> for an email alert. Use only facts in the sentence. Do not add advice.` 20 s `Promise.race` timeout. Validation: 1–100 printable ASCII characters; no `/signal|safe|ligtas|https?:|www\./i`; every number appears in the source. Subject `ADYA: Low Pressure Area inside PAR` / `ADYA: Low Pressure Area sa loob ng PAR`. Text `${body}\n\n${stopLabel}: ${baseUrl}/api/u/${token}`. Batches of 10 with `Promise.all`; retry a failed send once. Log `lpa_alert_sent` after the batch.

- [x] **Step 4: Wire `server/index.mjs`, `.env.example` and `deploy/compose.yaml`**

When `LPA_ALERTS_ENABLED === 'true'`, `emailSenderFromEnv(process.env)` returns a sender and `PUBLIC_BASE_URL` is set: create the alert store, pass `alertStore` and `sendEmail` to `createApp`, start the loop, call `stop()` in the existing SIGTERM/SIGINT handler. Otherwise alerts stay off. `.env.example`, commented:
```
# LPA email alerts: on when LPA_ALERTS_ENABLED=true and the three values below are set.
# Brevo free plan (300 emails/day): API key from Settings > SMTP & API; BREVO_SENDER must be a sender verified in Brevo.
# PUBLIC_BASE_URL builds unsubscribe links.
# LPA_ALERTS_ENABLED=true
# BREVO_API_KEY=
# BREVO_SENDER=you@example.com
# PUBLIC_BASE_URL=https://YOUR_PUBLIC_HOST
```
`deploy/compose.yaml` passes `LPA_ALERTS_ENABLED`, `BREVO_API_KEY`, `BREVO_SENDER`, `PUBLIC_BASE_URL` to the API.

- [x] **Step 5: Run the full suite** — `npm test`. All alert tests pass. Three unrelated tests failed on 2026-11-08: the hotline directory test (missing `data/hotlines/user-submitted-hotlines.md`) and two Scout tests that depend on a warning still being active.

- [x] **Step 6: Report changed files** (user commits)

---

### Task 6: "LPA alerts" header dialog ✅

**Files:**
- Create: `src/resident/EmailAlerts.jsx`
- Modify: `src/resident/ResidentAssessment.jsx` (labels, both nav lists, dialog body)
- Modify: `src/resident/resident.css` (`.email-alerts` form spacing and status styles)
- Test: `tests/email-alerts.spec.mjs`

**Interfaces:**
- Consumes: `POST /api/alerts/subscribe`, `POST /api/alerts/verify` (Task 4).
- Produces: `export default function EmailAlerts({ language })`.

- [x] **Step 1: Write the failing Playwright test**

`installBasemapFixture`, `page.goto('/?demo')`, routes mocked with `page.route('**/api/alerts/…')`.
- `subscribe flow`: header button `LPA alerts` → dialog `LPA email alerts`; fill `Email address`, choose `Filipino`, `Send code` → body `{ email: 'juan@example.com', language: 'fil' }`; fill `6-digit code`, `Confirm` → `You're subscribed.`
- `errors inline`: 400 → `Enter an email address like juan@gmail.com.`; 429 → `Too many codes requested. Try again later.`; 503 → `Email alerts aren't available right now. Try again later.`; 409 → `Email alerts are full for now. Follow PAGASA for LPA updates.`; verify 400 → `That code didn't match.`
- `Filipino UI`, `reachable from the mobile menu`, `verify uses the subscribed address…`, `Change email returns to an editable email field`, `Enter in the locked email field does not resubscribe`, `status messages are not styled as errors`.

- [x] **Step 2: Run it to verify it fails** — `npx playwright test tests/email-alerts.spec.mjs`.

- [x] **Step 3: Implement**

In `ResidentHeader`: `alerts` labels (en `LPA alerts` / fil `Mga LPA alert`; dialog title en `LPA email alerts` / fil `Mga email alert sa LPA`), `"alerts"` in both nav lists, `<EmailAlerts language={language} />` when `informationPage === "alerts"`.
`EmailAlerts`: two `<form>`s with visible `<label>`s, `type="email" autocomplete="email"` / `inputmode="numeric" autocomplete="one-time-code"`, status in an `aria-live="polite"` element, buttons disabled while a request is in flight. Consent (en): `We'll email you only when PAGASA reports a new Low Pressure Area inside PAR. You can stop anytime.` (fil): `Mag-e-email lang kami kapag may bagong Low Pressure Area sa loob ng PAR ayon sa PAGASA. Puwede kang huminto anumang oras.` After sending: `We sent a 6-digit code to your email. Check spam if you don't see it.`

- [x] **Step 4: Run tests to verify they pass** — `npx playwright test tests/email-alerts.spec.mjs` (8 pass).

- [x] **Step 5: Report changed files** (user commits)

---

### Task 7: Pre-launch checks (manual, before setting `LPA_ALERTS_ENABLED=true`)

- [x] **Step 1:** Find 3+ archived PAGASA Daily Weather synopses that mention an LPA (inside and outside PAR), e.g. via Wayback Machine copies of `pagasa.dost.gov.ph/weather`. Save each as a fixture and add a `parseSynopsis` test asserting the correct `insidePar`. If any wording breaks the parser, fix the parser (and the spec's Source section) before continuing.
  - Done 2026-11-12: 257 copies checked; all 50 different real synopses that mention an LPA give the right count, no parser change needed. Four saved as fixtures (`weather-2025-09-16`, `2026-05-06`, `2026-05-24`, `2026-06-30`) plus four older wordings in the `archived real LPA bulletins` test. No synopsis ever placed an LPA outside PAR, so that case stays covered by hand-written probes only.
- [x] **Step 2:** (Checked 2026-11-12: free account, sender "ADYA" active, `.env` key works — HTTP 200. No domain yet.) Set up Brevo: create a free account, verify the sender address (Senders, Domains & Dedicated IPs → Senders), create an API key (Settings → SMTP & API). Optional but recommended: verify a domain so emails don't land in spam.
- [ ] **Step 3:** Run `npm run db:migrate` on the target DB. Expected: success message, `adya_api` can insert into `email_subscribers`.
- [ ] **Step 4:** Dry-run then send the demo to the owner's inbox: edit `scripts/lpa-demo/subscribers.json`, run `npm run lpa:demo`, then `BREVO_API_KEY=… BREVO_SENDER=… npm run lpa:demo -- --send`. Check it arrives (inbox or spam) and whether Brevo adds branding.
- [ ] **Step 5:** With the API running and alerts enabled, subscribe the owner's address through the UI, receive the code, verify. Open the Stop link from a real alert: the page must only ask; the button must unsubscribe.
- [ ] **Step 6:** Report results to the user.

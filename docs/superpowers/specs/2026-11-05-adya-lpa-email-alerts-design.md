# ADYA LPA Email Alerts — Design

Date: 2026-11-05 (SMS design), revised 2026-11-08 (switched to email)
Status: implemented; pre-launch checks pending (see plan, Task 7)

## Goal

Email residents when PAGASA reports a new Low Pressure Area (LPA) inside the Philippine Area of
Responsibility (PAR), on a free tier.

## Why email, not SMS

The first design texted residents through Semaphore (paid per text). The free alternative, an Android
phone acting as an SMS gateway, needed a phone kept on and on the same network as the API. Brevo's free
plan sends 300 emails a day through an HTTPS API with no cost and no extra hardware.

Trade-off: SMS reached residents with no mobile data; email does not. Residents still need data or Wi-Fi
to receive the alert.

## Decisions

| Question | Decision |
|---|---|
| Audience | Residents, public sign-up |
| Trigger | LPA formed in or entered PAR only (no tropical cyclone or signal alerts) |
| Who decides | Code decides from PAGASA text; the AI only words the email body, with a fixed-template fallback |
| Email provider | Brevo free plan (300 emails/day for the whole account), behind one `sendEmail` function |
| Sign-up | Email address + 6-digit emailed code; unsubscribe link in every alert |
| Capacity | At most 250 subscribers and 50 sign-up codes a day, so one alert plus a day's codes fits in 300 |
| Delivery guarantee | State saved before sending: an interrupted send may miss someone, never emails anyone twice for one bulletin |

## Source

`https://www.pagasa.dost.gov.ph/weather` — the Daily Weather page. Its "Synopsis" paragraph is in the
server-rendered HTML (verified 2026-11-05, HTTP 200, no bot blocking). Issued about twice a day
(label seen: "Issued at: 4:00 AM, 05 November 2026").

The PAGASA CAP feed already used in `server/live/warnings.mjs` does not carry LPAs, so it is not used.

**Verified 2026-11-12** against 257 Wayback Machine copies of the page (2022–2026). Real wording:
"At 3:00 AM today, the Low Pressure Area (LPA) was estimated based on all available data at 670 km East of
Hinatuan, Surigao del Sur (8.5°N, 132.4°E)." Variants seen: "over the coastal waters of …", "in the
vicinity of …", "Meanwhile, the other Low Pressure Area (LPA) …" (two LPAs), "(formerly "ADA")", and
"Trough of (a) Low Pressure Area (LPA) affecting …" (no position, not counted). Every LPA in a synopsis
was inside PAR; "OUTSIDE PAR" appears only in a separate tropical cyclone table, which the parser does
not read. The current layout ("Issued at:" with a colon) dates from July 2025; older copies use a
different heading and fail to parse, which is the intended no-alert behavior if the layout changes again.

## 1. Detection — `server/live/lpa.mjs`

`parseSynopsis(html)` → `{ issuedAt, synopsis, lpas: [{ text, insidePar }] }`

- Throws if the "Synopsis" panel or the "Issued at" label is missing or unparseable.
- A sentence that mentions "Low Pressure Area" or "LPA" (whole word) **and gives a position** (estimated,
  located, last tracked, km, or over/near/off a place) is one LPA. "Two/three LPAs" counts as that many.
- `insidePar` is `false` when the sentence, or a following "It/This … outside PAR" sentence, says the LPA is
  outside PAR; otherwise `true`.

`isNewer(previous, current)` and `shouldAlert(previous, current)`:
- `previous` is the stored `{ issuedAt, insideCount }`, or `null`.
- `null` previous → no alert (first run only records state).
- Same or older `issuedAt` → no alert, no state change (a stale bulletin never rewinds state).
- Alert when the bulletin is newer and `current.insideCount > previous.insideCount`. A second LPA entering
  while one is already inside PAR alerts again; repeat bulletins about the same LPA never do.

A fetch or parse failure is never read as "no LPA": it logs `lpa_check_failed`, sends nothing and
leaves state untouched.

## 2. Subscription and data

### Migration `server/db/migrations/002-lpa-alerts.sql`

- `email_subscribers`: `email text primary key` (trimmed, lowercased), `language text check in ('en','fil')`,
  `verified_at timestamptz`, `unsubscribe_token text unique not null`, `created_at timestamptz default now()`.
- `email_codes`: `email text`, `code_hash text`, `language text check in ('en','fil')` (verify has no language
  input, so it rides on the code), `expires_at timestamptz` (10 minutes), `attempts int default 0`,
  `created_at timestamptz default now()`. Index on `(email, created_at)`.
- `lpa_state`: single row (`id boolean primary key default true check (id)`), `issued_at timestamptz`,
  `inside_count int`.

`server/db/migrate.mjs` applies 002 and grants `adya_api` `SELECT, INSERT, UPDATE, DELETE` on these
three tables only. All hazard tables stay read-only for the API.

A local database that ran the earlier SMS version of 002 keeps unused `sms_*` tables; they can be dropped by hand.

### Limits (`server/alerts/store.mjs`)

- Per address: at most 3 codes an hour.
- All addresses: at most 50 codes in a rolling 24 hours. Codes are kept 24 hours before cleanup, and a
  used code is marked dead (`attempts = 5`) instead of deleted, so it still counts.
- Subscribers: at most 250. Checked when a code is requested (no code email is wasted on a full list) and
  again inside the verify transaction. Both run under one Postgres advisory lock, so concurrent requests
  cannot push past either cap. An existing subscriber can always re-verify (for example to change language);
  re-verifying keeps the unsubscribe token already emailed out.

### Endpoints (in `server/http/app.mjs`, existing routing style)

All return 503 `alerts_unavailable` when alerts are not configured.

- `POST /api/alerts/subscribe {email, language}`
  - The email is trimmed and lowercased; it must be at most 254 characters, have exactly one `@`, no spaces,
    and a dot in the domain. Otherwise, or if language is not `en`/`fil` → 400 `invalid_params`.
  - List full → 409 `alerts_full`. Rate limited → 429 `rate_limited`.
  - Stores a SHA-256 hash of `email:code` and emails the 6-digit code (subject `Your ADYA code: <code>`,
    fil `ADYA code: <code>`). Send failure → 503 `email_failed`.
  - Same success response whether or not the address is already subscribed.
- `POST /api/alerts/verify {email, code}`
  - Correct, unexpired code with fewer than 5 attempts → upsert subscriber with a new 8-character token.
  - Wrong code increments `attempts`; the 5th wrong try kills the code. → 400 `invalid_code`.
  - List filled since the code was sent → 409 `alerts_full`.
- `GET /api/u/<token>` → a page asking "Stop ADYA LPA email alerts?" with an Unsubscribe button. It does
  **not** unsubscribe: email link scanners open every link in an email and would unsubscribe people silently.
- `POST /api/u/<token>` (the button) → deletes the subscriber row and returns "You're unsubscribed from ADYA
  LPA alerts". An unknown or malformed token returns the same page.

The path is `/api/u/` rather than `/u/` because Caddy only forwards `/api/*` to the API.

### UI

A "LPA alerts" entry in `ResidentHeader` (and the mobile menu), next to the hotline directory, opens the
"LPA email alerts" dialog (`src/resident/EmailAlerts.jsx`). Steps: email + language (English/Filipino) +
consent line ("We'll email you only when PAGASA reports a new Low Pressure Area inside PAR. You can stop
anytime.") → code entry (with "Check spam if you don't see it") → confirmation. Errors (invalid email, too
many codes, wrong code, list full, unavailable) are shown inline in an `aria-live` status.

### Data rules

- Only email address and language are stored. No name, no location.
- Unsubscribe deletes the row.
- Email addresses, codes and tokens never appear in logs; error messages from the sender never echo the address.

## 3. Sending — `server/live/lpa-alerts.mjs`

Started from `server/index.mjs` only when `LPA_ALERTS_ENABLED=true` and `BREVO_API_KEY`, `BREVO_SENDER`
and `PUBLIC_BASE_URL` are all set; otherwise alerts stay off. Stopped on SIGTERM/SIGINT with the existing shutdown.

Every 30 minutes:
1. Fetch `/weather`, `parseSynopsis`. Failure → log `lpa_check_failed`, end round.
2. Read `lpa_state`. If the bulletin is newer: load subscribers (when alerting), then write the new state
   **before sending**. A subscriber lookup failure leaves state untouched so a later run retries.
3. If alerting, compose one body per language from the last inside-PAR LPA sentence:
   - Ask Ollama (existing `askOllama`, 20 s timeout) for one plain sentence "for an email alert".
   - Accept only if: 1–100 printable ASCII characters; no "signal", "safe"/"ligtas", `http(s):` or `www.`;
     every number in it appears in the source sentence. Prefix `PAGASA: ` if the reply does not name PAGASA.
     Otherwise use the template body.
   - Template body (en): `PAGASA reports a Low Pressure Area inside PAR (bulletin <time>, <date>). Follow PAGASA and your LGU.`
   - Template body (fil): `Iniulat ng PAGASA ang Low Pressure Area sa loob ng PAR (bulletin <time>, <date>). Sundin ang PAGASA at LGU.`
4. Email each verified subscriber, in batches of 10:
   - Subject: `ADYA: Low Pressure Area inside PAR` / `ADYA: Low Pressure Area sa loob ng PAR`.
   - Text, always built by code: `<body>\n\nStop these alerts: <PUBLIC_BASE_URL>/api/u/<token>`
     (fil: `Itigil ang mga alert na ito: …`).
   - A failed send is retried once, then logged as `email_send_failed` (no address). One failure never stops the batch.
   - `lpa_alert_sent` is logged after the batch.

`sendEmail(to, subject, text)` (`server/live/email.mjs`) is the only Brevo-specific code: `POST
https://api.brevo.com/v3/smtp/email` with the `api-key` header, sender name `ADYA` and address
`BREVO_SENDER`, 15 s timeout. Brevo requires `htmlContent`, so the text is also sent as HTML: escaped,
URLs made clickable, newlines as `<br>`. Brevo does not accept standard headers, so there is no
`List-Unsubscribe` header; the link in the body is the unsubscribe path.

Config in `.env.example` and `deploy/compose.yaml`: `LPA_ALERTS_ENABLED`, `BREVO_API_KEY`, `BREVO_SENDER`
(a sender verified in Brevo), `PUBLIC_BASE_URL` (for unsubscribe links). Dev and demo modes leave alerts off.

## Demo

`npm run lpa:demo` runs the real alert check once against a mock bulletin (`scripts/lpa-demo/`). Dry run by
default; `-- --send` emails the addresses in `subscribers.json` through Brevo. See `scripts/lpa-demo/README.md`.

## Testing

- `tests/live/lpa.test.mjs`: `parseSynopsis` on a saved copy of the 2026-11-05 page (no LPA), four archived
  pages with real LPA wording, and hand-written synopses (inside, outside, two LPAs, malformed); `shouldAlert` cases.
- `tests/live/email.test.mjs`: address validation, Brevo request shape, escaped HTML, errors never leak the address.
- `tests/live/lpa-alerts.test.mjs`: template copy, AI-reply checks and fallback, first run, one email per
  subscriber per bulletin, state saved before sending, stale bulletin, retry once, failures don't stop the batch.
- `tests/live/alerts-http.test.mjs`: subscribe/verify, bad input, 429, 409 full, 503 send failure,
  GET unsubscribe does not delete and POST does, logs never contain the address.
- `tests/integration/alert-store.test.mjs` (needs `TEST_DATABASE_URL`): per-address and daily caps, subscriber
  cap with re-verify, attempts, expiry, cleanup, unsubscribe, LPA state.
- `tests/email-alerts.spec.mjs` (Playwright): dialog flow, inline errors, Filipino UI, mobile menu.
- Before enabling: confirm the parser against archived real LPA bulletins; one real send to the owner's inbox.

## Known limits

- Emails sent through Brevo from a free address such as Gmail may land in spam. Verifying a domain in Brevo fixes that.
- Whether Brevo's free plan adds its branding to transactional emails is unconfirmed.
- The 300/day cap resets at 00:00 UTC (8:00 AM Manila). Two alerts in one UTC day with a full list would exceed it;
  the overflow fails and is logged as `email_send_failed`.

## Out of scope

Tropical cyclone and signal alerts, location-based targeting, SMS, admin dashboard, per-subscriber resume
of interrupted sends.

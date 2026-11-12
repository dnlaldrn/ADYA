# LPA email alert demo (mock data)

Runs ADYA's real LPA alert check once against a **mock** PAGASA bulletin, without a database or server.
By default it is a **dry run**: it prints the emails it would send. With `--send` it emails the addresses you list, through Brevo's free plan.

The mock data is not a real PAGASA bulletin. Do not show it to residents as one.

## Files

| File | What it is |
|---|---|
| `mock-weather-lpa.html` | Mock PAGASA Daily Weather page: one LPA inside PAR, issued 4:00 PM, 05 November 2026 |
| `subscribers.json` | Who gets the demo email. **Contains a placeholder address you must edit.** |
| `run.mjs` | Runs the alert check once with the files above |

The demo pretends the previous bulletin had no LPA inside PAR, so the mock bulletin always counts as a new LPA and triggers one email per subscriber.

## Steps

### 1. Install dependencies (once)

```bash
npm install
```

### 2. Replace the placeholder address

Open `scripts/lpa-demo/subscribers.json`:

```json
[
  { "email": "you@example.com", "language": "en" }
]
```

Replace `you@example.com` with an email address you own. `language` is `"en"` (English) or `"fil"` (Filipino). To email several people, add more entries:

```json
[
  { "email": "juan@gmail.com", "language": "en" },
  { "email": "maria@yahoo.com", "language": "fil" }
]
```

Only list addresses whose owners agreed to receive the demo email.

### 3. Dry run (nothing sent)

```bash
npm run lpa:demo
```

Expected output:

```
[DRY RUN] To juan@gmail.com
Subject: ADYA: Low Pressure Area inside PAR

PAGASA reports a Low Pressure Area inside PAR (bulletin 4:00 PM, Nov 5). Follow PAGASA and your LGU.

Stop these alerts: http://localhost:5173/api/u/demo1234
[log] lpa_alert_sent

Result: {"alerted":true,"sent":1,"failed":0} (dry run, nothing sent)
```

If the placeholder is still there, it stops with:
`subscribers.json entry 1: "you@example.com" is not a real email address. Replace it with one you own (see scripts/lpa-demo/README.md).`

**Message wording:** if Ollama is running locally (`http://localhost:11434`), the AI writes a short summary of the PAGASA sentence. Otherwise the fixed template shown above is used.

### 4. Real send, free: Brevo

Brevo's free plan sends 300 emails a day (resets at 00:00 UTC, 8:00 AM Manila).

1. Create a free account at https://www.brevo.com.
2. **Verify a sender:** Settings → Senders, Domains & Dedicated IPs → Senders → add the address the emails come from (your Gmail works), then click the link Brevo emails you.
3. **Create an API key:** Settings → SMTP & API → API Keys → Generate. It starts with `xkeysib-`.
4. Run, with your key and verified sender:

Git Bash:

```bash
BREVO_API_KEY=xkeysib-... BREVO_SENDER=you@gmail.com npm run lpa:demo -- --send
```

PowerShell:

```powershell
$env:BREVO_API_KEY = "xkeysib-..."; $env:BREVO_SENDER = "you@gmail.com"; npm run lpa:demo -- --send
```

Expected: `Result: {"alerted":true,"sent":1,"failed":0}`, and the email arrives a few seconds later from "ADYA". **Check the spam folder:** emails sent through Brevo from a Gmail address often land there. Verifying your own domain in Brevo fixes that.

A `failed` count above 0 with `email_send_failed` in the log usually means a wrong API key or an unverified sender.

### Other options

- `PUBLIC_BASE_URL=https://your-domain` changes the Stop link. The default is `http://localhost:5173`.

### Using Brevo for the real alerts (not just the demo)

Put `BREVO_API_KEY`, `BREVO_SENDER`, `PUBLIC_BASE_URL` and `LPA_ALERTS_ENABLED=true` in `.env`, then start the API (`npm run api:start`).

To stay inside the 300-a-day free limit, the API accepts at most 250 subscribers and sends at most 50 sign-up codes a day. When the list is full, the sign-up dialog says so.

The Stop link in the demo uses the fixed token `demo1234`. It does not unsubscribe anyone, because demo subscribers are not stored in the database.

Each run sends one email per address. Running it again sends again.

## Changing the mock bulletin

Edit the `<p>` inside `panel-body` in `mock-weather-lpa.html`. For example:

- `… 1,450 km East of Mindanao (outside PAR).` → no email (LPA outside PAR).
- Remove the LPA sentence → no email.
- Change `Issued at: 4:00 PM, 05 November 2026` to set the bulletin time shown in the template.

Keep the `Issued at:` label and the `panel-heading` / `panel-body` structure. Without them the check fails, logs `lpa_check_failed`, and sends nothing (by design).

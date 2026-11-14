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

Brevo's free plan sends 300 emails a day (resets at 00:00 UTC, 8:00 AM Manila). No domain is needed for the demo. Brevo's menu names may differ slightly from the ones below.

1. **Account:** create a free account at https://www.brevo.com, confirm your email and finish the profile Brevo asks for. Brevo may hold sending until the profile is complete.
2. **Verify a sender:** your name (top right) → Senders, Domains & Dedicated IPs → Senders → Add sender. From name `ADYA`, from email an address you own (your Gmail works). Confirm it with the link Brevo emails you.
3. **Create an API key:** your name → SMTP & API → API Keys → Generate a new API key. Copy it right away; Brevo shows it only once. It starts with `xkeysib-`. The SMTP key on the other tab (`xsmtpsib-`) does not work.
4. **Put both in `.env`** (never commit `.env`):
   ```
   BREVO_API_KEY=xkeysib-...
   BREVO_SENDER=you@gmail.com
   ```
5. **Check the key.** Prints `200 key works`, or Brevo's reason it was refused:
   ```
   node --env-file=.env -e "fetch('https://api.brevo.com/v3/account',{headers:{'api-key':process.env.BREVO_API_KEY}}).then(async r=>console.log(r.status, r.ok ? 'key works' : await r.text()))"
   ```
6. **Send:**
   ```
   node --env-file=.env scripts/lpa-demo/run.mjs --send
   ```
   `npm run lpa:demo` does not read `.env`; this form does, and keeps the key out of your shell history.

Expected: `Result: {"alerted":true,"sent":1,"failed":0}`, and the email arrives a few seconds later from "ADYA". **Check the spam folder:** without a verified domain, the first emails usually land there (see [Keep it out of spam on demo day](#keep-it-out-of-spam-on-demo-day)).

### No domain for the demo

Skip Brevo's domain authentication. It needs DNS records on a domain you own, and `adya.vercel.app` can't be used: Vercel owns the `vercel.app` DNS, so nobody can add Brevo's DKIM records there. If you added it under Senders, Domains & Dedicated IPs → Domains, delete it. Leaving it there doesn't stop sending, but it never verifies.

### Keep it out of spam on demo day

A day before the demo:

1. Send one test email to each inbox you'll show.
2. Find it in spam and click **Not spam**.
3. Add the sender address to your contacts.

Gmail remembers this, so later emails usually reach the inbox. Check again shortly before presenting.

### If sending fails

The log only shows `email_send_failed` (addresses and error details are never logged). To see why, open Brevo → Transactional → Logs, or run the key check in step 5.

| What you see | Cause |
|---|---|
| 401 "Key not found" | Wrong key, or the `xsmtpsib-` SMTP key was used |
| 401 "unrecognised IP address" | Brevo blocks unknown IPs: allow yours under your name → Security → Authorized IPs, or use the link in the email Brevo sent you |
| 400 about the sender | `BREVO_SENDER` isn't a verified sender |
| Sent, but in spam | Expected without a domain; see the section above |

### Other options

- `PUBLIC_BASE_URL=https://your-domain` changes the Stop link. The default is `http://localhost:5173`.

### Full sign-up flow (code email, confirm, Stop link)

Everything runs on your PC; nothing needs deploying.

1. Add to `.env`, next to `BREVO_API_KEY` and `BREVO_SENDER`:
   ```
   LPA_ALERTS_ENABLED=true
   PUBLIC_BASE_URL=http://localhost:5173
   ```
2. Start the database, tables, API and website as in [docs/setup/run-locally.md](../../docs/setup/run-locally.md) (read its "Testing LPA email alerts" notes).
3. Open http://localhost:5173 → **LPA alerts** → enter your email → **Send code** → type the code from the email → "You're subscribed."
4. Test the Stop link without waiting for a real LPA. Get your token:
   ```
   docker compose -f deploy/compose.yaml --env-file .env exec db psql -U adya_importer -d adya -c "SELECT unsubscribe_token FROM email_subscribers WHERE email = 'you@gmail.com';"
   ```
   Open `http://localhost:5173/api/u/<token>`. The page only asks; clicking **Unsubscribe** removes you.

To stay inside the 300-a-day free limit, the API accepts at most 250 subscribers and sends at most 50 sign-up codes a day. When the list is full, the sign-up dialog says so.

The Stop link in the demo uses the fixed token `demo1234`. It does not unsubscribe anyone, because demo subscribers are not stored in the database.

Each run sends one email per address. Running it again sends again.

## Changing the mock bulletin

Edit the `<p>` inside `panel-body` in `mock-weather-lpa.html`. For example:

- `… 1,450 km East of Mindanao (outside PAR).` → no email (LPA outside PAR).
- Remove the LPA sentence → no email.
- Change `Issued at: 4:00 PM, 05 November 2026` to set the bulletin time shown in the template.

Keep the `Issued at:` label and the `panel-heading` / `panel-body` structure. Without them the check fails, logs `lpa_check_failed`, and sends nothing (by design).

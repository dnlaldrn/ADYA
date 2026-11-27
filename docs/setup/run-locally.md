# Run ADYA locally

Needs Node 24 and Docker Desktop (Windows commands below are PowerShell).

## What runs where

| Address | What it is | Start it with | Needed for |
|---|---|---|---|
| `127.0.0.1:5433` | PostgreSQL + PostGIS (Docker) | `docker compose … up -d --wait db` | everything below |
| http://127.0.0.1:3001 | API | `npm run api:dev` | live weather, Scout, **LPA email alerts** |
| http://127.0.0.1:4180 | Hazards demo server (Batangas) | `npm run hazards:demo -- …` | **hazard maps** |
| http://localhost:5173 | Website, dev mode (no offline) | `npm run dev` | daily work |
| http://127.0.0.1:4174 | Website, production build (offline works) | `npm run build` then `npm run preview -- …` | offline demo |
| http://localhost:11434 | Ollama (optional) | Ollama app | Scout answers, alert wording |

Open the website at **5173 or 4174**. Both forward requests like this:

| Request | Goes to | Notes |
|---|---|---|
| `/api/alerts/subscribe`, `/api/alerts/verify`, `/api/u/<token>` | API, 3001 | always, so the API must be running for alerts |
| every other `/api/…` (`/api/health`, `/api/hazard-releases/current`, `/api/assessments`, `/api/live/…`, `/api/chat`) | `VITE_HAZARD_SERVICE_URL` (4180), or 3001 if it is unset | |
| `/hazard-products/…` (map tiles, `.pmtiles`) | `VITE_HAZARD_SERVICE_URL` (4180), or 8080 if it is unset | nothing runs on 8080 locally |

The API on 3001 has **no hazard data** of its own (no release is published), so it answers
`/api/hazard-releases/current` with `release_unavailable`. Hazard maps only load when `/api` and `/hazard-products`
go to the demo server on 4180.

## First time

1. Install:
   ```powershell
   npm ci
   ```
2. Copy `.env.example` to `.env` and fill in the passwords. Never commit `.env`. For hazard maps, `.env` needs
   exactly this line (not `4174`: that is the website itself, and requests loop until they time out):
   ```
   VITE_HAZARD_SERVICE_URL=http://127.0.0.1:4180
   ```
   For LPA alerts, also add the lines in [LPA email alerts](#lpa-email-alerts).
3. Start the database (step 1 below), then create the tables. `IMPORT_DATABASE_URL` uses the Docker host name `db`,
   which only resolves inside Docker, so run the migration in the importer container:
   ```powershell
   docker compose -f deploy/compose.yaml --env-file .env --profile tools run --rm --build importer node server/db/migrate.mjs
   ```
   It prints `Hazard migration and read-only API role applied.` Run it again whenever a file in
   `server/db/migrations/` changes. The first `--build` takes several minutes.
4. The hazards demo needs the private demo data in `var/hazards/noah-demo/` (not in git).

## Every time, in order

Each server runs in its own terminal.

1. **Database** (Docker Desktop must be running):
   ```powershell
   docker compose -f deploy/compose.yaml --env-file .env up -d --wait db
   ```
2. **API** on 3001. It reads `.env` itself:
   ```powershell
   npm run api:dev
   ```
   `api:dev` restarts when server code changes; `npm run api:start` doesn't.
3. **Hazards demo server** on 4180:
   ```powershell
   npm run hazards:demo -- --runtime var/hazards/noah-demo/noah-batangas-20261028-v2/runtime.private.json --port 4180
   ```
   It prints `Private Batangas demo: http://127.0.0.1:4180`.
4. **Website**, one of:
   - Dev: `npm run dev`, open http://localhost:5173
   - Production build (needed for offline):
     ```powershell
     npm run build
     npm run preview -- --host 127.0.0.1 --port 4174
     ```
     Open http://127.0.0.1:4174. Run `npm run build` again after code changes.

Pick a place in **Batangas** (e.g. Lipa City). Elsewhere, hazards show as unavailable: the demo data only covers
Batangas.

Vite and the API read `.env` only when they start. **Restart them after editing `.env`.**

Other pages: `/?live` shows the live weather page. `npm run dev:demo` and http://localhost:5173/?demo show the labeled
demo assessment (dev mode only).

### Check that the parts can reach each other

Use `curl.exe`, not `curl` (in Windows PowerShell `curl` is a different command):

```powershell
curl.exe -s http://127.0.0.1:3001/api/health                    # {"ok":true}
curl.exe -s http://127.0.0.1:4180/api/hazard-releases/current   # starts {"schemaVersion":2,"releaseId":"noah-batangas-20261028-v2"
curl.exe -s http://localhost:5173/api/hazard-releases/current   # same as the line above: the website reaches 4180
curl.exe -s -X POST -H "content-type: application/json" -d "{}" http://localhost:5173/api/alerts/subscribe
#   {"error":{"code":"invalid_params",...}} = alerts are on; "alerts_unavailable" = see LPA email alerts below
```

For the production build, use `http://127.0.0.1:4174` in the last two lines.

### Hazard maps don't load

| What you see | Cause | Fix |
|---|---|---|
| The map keeps loading; `/api` requests time out in DevTools → Network | `VITE_HAZARD_SERVICE_URL` points at the website itself (e.g. `4174`) | Set it to `http://127.0.0.1:4180`, restart Vite |
| Hazards "unavailable" everywhere | `/api` goes to 3001: `VITE_HAZARD_SERVICE_URL` is unset, or Vite wasn't restarted after setting it | Set it, restart Vite |
| Same, and `curl.exe http://127.0.0.1:4180/api/health` fails | Demo server isn't running | Start it (step 3) |
| Demo server stops with `Private demo unavailable: check owned runtime, validation and product identities.` | Database isn't running, or files in `var/hazards/noah-demo/` changed | Start the database; restore the demo files |
| Unavailable only outside Batangas | Expected | Pick a place in Batangas |
| The app says it is offline | `/api/health` fails, so the backend isn't reachable | Check the servers above |

You can also open http://127.0.0.1:4180 directly: it serves the last `npm run build` together with hazards, but
the LPA alerts dialog says alerts aren't available there. Use 5173 or 4174.

## Offline demo

Use the production build at http://127.0.0.1:4174 (dev mode has no service worker, so nothing is saved).

1. **Online**: open http://127.0.0.1:4174 and pick a place in Batangas.
2. **Wait** for the status line to say **"Offline-ready · saved HH:MM"**.
3. **Offline**: DevTools (F12) → **Network** → throttling **Offline** → reload. The saved area opens with its
   hazards and the status says **"Offline · using copy from HH:MM"**.
4. **Back online**: throttling **No throttling**. The status says **"Back online · updated HH:MM"**.

If it goes wrong:

- **Keep the same address the whole time.** The saved copy belongs to one origin, so `127.0.0.1:4174`,
  `localhost:4174` and `127.0.0.1:4173` each have their own (empty) copy.
- **Use DevTools Offline, not Wi-Fi off.** The local servers still answer without Wi-Fi, so the app stays online.
- **"No offline copy yet"**: the app thinks it is offline and nothing is saved. Usually a server isn't running
  (a failed `/api/health` counts as offline), or you went offline before "Offline-ready" appeared.
- **"Couldn't save for offline"**: the browser console shows `ADYA offline save failed` with the cause.

## LPA email alerts

Residents sign up in the **LPA alerts** dialog. The API on 3001 handles sign-ups, checks PAGASA when it starts and
every 30 minutes, and emails verified subscribers when a new Low Pressure Area is inside PAR.

### Turn them on

1. Set up Brevo (free account, verified sender, API key): steps 1–5 of
   [scripts/lpa-demo/README.md](../../scripts/lpa-demo/README.md#4-real-send-free-brevo).
2. Add to `.env`:
   ```
   LPA_ALERTS_ENABLED=true
   BREVO_API_KEY=xkeysib-...
   BREVO_SENDER=you@gmail.com
   PUBLIC_BASE_URL=http://localhost:5173
   ```
   `PUBLIC_BASE_URL` is the start of the Stop link in every email (`<PUBLIC_BASE_URL>/api/u/<token>`). Use the
   website address you run (`http://localhost:5173` or `http://127.0.0.1:4174`), or `http://127.0.0.1:3001`, which
   works whenever the API runs. On a real server, use its public address.
3. Restart the API. If any of the four values is missing, alerts stay off and the dialog says
   "Email alerts aren't available right now".

The website sends alert requests to 3001 even while hazards come from 4180, so run both servers.

### Try the sign-up

1. Open http://localhost:5173 (or http://127.0.0.1:4174) → **LPA alerts** → enter your email → **Send code**.
2. Type the 6-digit code from the email (check spam) → **Confirm** → "You're subscribed."
3. Test the Stop link without waiting for a real LPA. Get your token:
   ```powershell
   docker compose -f deploy/compose.yaml --env-file .env exec db psql -U adya_importer -d adya -c "SELECT unsubscribe_token FROM email_subscribers WHERE email = 'you@gmail.com';"
   ```
   Open `<PUBLIC_BASE_URL>/api/u/<token>`. The page only asks; clicking **Unsubscribe** removes you.

Limits (Brevo's free plan is 300 emails a day): 250 subscribers, 50 sign-up codes a day, 3 codes an hour per
address. When the list is full, the dialog says so.

| Dialog says | Cause |
|---|---|
| "Email alerts aren't available right now" | API not running, one of the four `.env` values missing (restart the API after adding it), Brevo refused the email, or you opened 4180 directly |
| "Too many codes requested" | 3 codes in the last hour for this address, or 50 today |
| "That code didn't match" | Wrong or expired code (codes last 10 minutes) |

The API log shows `email_send_failed` when Brevo refuses; Brevo → Transactional → Logs shows why.

### Demo send with a mock bulletin

To show an alert email without a real LPA, run the check once against a mock PAGASA page. It reads
`scripts/lpa-demo/subscribers.json`, not the database, and needs no server:

```powershell
npm run lpa:demo                                         # dry run: prints the email
node --env-file=.env scripts/lpa-demo/run.mjs --send     # really sends, through Brevo
```

Details: [scripts/lpa-demo/README.md](../../scripts/lpa-demo/README.md).

**Warning:** with alerts on, the API emails every verified subscriber for real when PAGASA reports a new LPA
inside PAR. Ollama (http://localhost:11434) writes a short summary if it is running; otherwise a fixed template is used.

## Contact form (EmailJS)

The **Contact** window sends each inquiry straight from the visitor's browser to EmailJS, which emails it to you.
It needs no server, so it also works on a static deploy.

1. Create a free account at https://www.emailjs.com.
2. **Email Services** → **Add New Service** → **Gmail**, and connect your Gmail.
3. **Email Templates** → **Create New Template**:
   - **To Email**: your Gmail
   - **Subject**: `ADYA inquiry`
   - **Content**: include `{{message}}`, `{{reply_to}}` and `{{language}}`, e.g.
     ```
     {{message}}

     From: {{reply_to}}
     Language: {{language}}
     ```
   - **Reply To**: `{{reply_to}}`
4. Copy the three IDs into `.env` (service ID from Email Services, template ID from the template, public key from
   the **Account** page, under **Public Key**):
   ```
   VITE_EMAILJS_SERVICE_ID=service_...
   VITE_EMAILJS_TEMPLATE_ID=template_...
   VITE_EMAILJS_PUBLIC_KEY=...
   ```
5. Restart Vite (`npm run dev`, or `npm run build` and the preview). Vite reads these only when it starts.
6. Check three things with real sends from **Contact**:
   - **With an email typed:** open it in Gmail and press **Reply**. It should go to the address typed in the form.
     If it doesn't, the sender's address is still in the email body (`From:` line).
   - **With the email left blank:** it must arrive too. If the form says "Couldn't send", EmailJS is refusing the
     empty **Reply To**; clear that field in the template and rely on the `From:` line instead.
   - **A two-line message:** check the line break survives. If the lines run together, open the template content's
     code view and wrap the variable: `<div style="white-space: pre-wrap">{{message}}</div>`.

Limits on the free plan: 200 emails a month (EmailJS drops extra messages; nothing is billed) and 1 per second.
The three values are visible in the page by design. Restricting them to your site's address (**Account** →
**Security** → domain allowlist) needs a paid plan, so on the free plan anyone who copies them can use up the
monthly 200.

If a value is missing, the form shows "Couldn't send. Try again later." The rest of the app is unaffected.

## Stop

Ctrl+C in each server terminal, then:

```powershell
docker compose -f deploy/compose.yaml --env-file .env stop db
```

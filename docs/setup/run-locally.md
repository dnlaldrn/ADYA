# Run ADYA locally

Three parts: the database (Docker), the API (port 3001) and the website (Vite, port 5173).
Needs Node 24 and Docker Desktop.

## First time

```powershell
npm ci
```

## Every time, in order

1. **Database** (Docker Desktop must be running):
   ```powershell
   docker compose -f deploy/compose.yaml --env-file .env up -d --wait db
   ```
2. **Tables** (once, and again after migrations change; also creates the LPA alert tables):
   ```powershell
   npm run db:migrate
   ```
3. **API** on port 3001, in its own terminal. It reads `.env` itself:
   ```powershell
   npm run api:dev
   ```
   `api:dev` restarts when server code changes; `npm run api:start` runs without that.
4. **Website** on port 5173, in another terminal:
   ```powershell
   npm run dev
   ```
   Open http://localhost:5173. For the labeled demo, run `npm run dev:demo` and open http://localhost:5173/?demo.

## Demo: hazards (Batangas), online and offline

The hazards demo server answers `/api` itself (including `/api/health`) and serves the hazard map files, so the
API on 3001 is not needed. It needs the private demo data in `var/hazards/noah-demo/`.

### Setup

1. **Database**: step 1 above.
2. **Point Vite at the demo server**: in `.env`, uncomment
   ```
   VITE_HAZARD_SERVICE_URL=http://127.0.0.1:4180
   ```
3. **Hazards demo server** on port 4180, in its own terminal:
   ```powershell
   npm run hazards:demo -- --runtime var/hazards/noah-demo/noah-batangas-20261028-v2/runtime.private.json --port 4180
   ```
   If it stops with "Matching automated demo validation/product identity required", the demo files in
   `var/hazards/noah-demo/` no longer match their recorded checksums.
4. **Production build** at one fixed address, in another terminal:
   ```powershell
   npm run build -- --mode demo
   npm run preview -- --host 127.0.0.1 --port 4174
   ```
   Offline mode only works in a production build: `npm run dev` has no service worker, so nothing is saved.
   To show hazards online only, `npm run dev` and http://localhost:5173 are enough.

### The demo

1. **Online**: open http://127.0.0.1:4174 and pick a place in **Batangas** (e.g. Lipa City). Elsewhere, hazards
   show as unavailable.
2. **Wait** for the status line to say **"Offline-ready · saved HH:MM"**.
3. **Offline**: DevTools (F12) → **Network** → throttling **Offline** → reload. The saved area opens with its
   hazards and the status says **"Offline · using copy from HH:MM"**.
4. **Back online**: set throttling to **No throttling**. The status says **"Back online · updated HH:MM"**.

### If it goes wrong

- **Keep the same address the whole time.** The saved copy belongs to one origin, so `127.0.0.1:4174`,
  `localhost:4174` and `127.0.0.1:4173` each have their own (empty) copy.
- **Use DevTools Offline, not Wi-Fi off.** The local backend still answers without Wi-Fi, so the app stays online.
- **"No offline copy yet"** means the app thinks it is offline and nothing is saved. Usually the backend is not
  running (the app treats a failed `/api/health` as offline), or you went offline before "Offline-ready" appeared.
- **"Couldn't save for offline"**: the browser console shows `ADYA offline save failed` with the cause.

To demo offline mode without hazards, skip setup steps 2–3 and run the API instead (`npm run api:start`, with
`VITE_HAZARD_SERVICE_URL` commented out).

## Testing LPA email alerts

- If `.env` has `VITE_HAZARD_SERVICE_URL=http://127.0.0.1:4180`, Vite sends `/api` to the hazards demo server
  (`npm run hazards:demo`), not to the API on 3001. That server has no email alerts, so the "LPA alerts" dialog
  says alerts aren't available. Comment the line out with `#` and restart `npm run dev`; uncomment it to use the
  hazards demo again.
- Alerts stay off until `.env` also has (plus `BREVO_API_KEY` and `BREVO_SENDER`):
  ```
  LPA_ALERTS_ENABLED=true
  PUBLIC_BASE_URL=http://localhost:5173
  ```
  `localhost` is fine for a local test of the Stop link; use the public address on the real server.
  Restart the API after editing `.env`.
- Brevo setup and a one-off demo send: [scripts/lpa-demo/README.md](../../scripts/lpa-demo/README.md).

**Warning:** with alerts on, the API checks PAGASA at start and every 30 minutes. If a new LPA is inside PAR,
it emails every verified subscriber for real.

## Stop

Ctrl+C in the API and website terminals, then:

```powershell
docker compose -f deploy/compose.yaml --env-file .env stop db
```

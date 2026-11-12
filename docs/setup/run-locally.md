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

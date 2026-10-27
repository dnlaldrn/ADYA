# ADYA Live Satellite, Live Data and Offline Design

Date: 2026-10-27
Status: Draft for review (revised: offline support and 14-day forecast)

## Intent

Residents see current conditions alongside long-term susceptibility: a satellite basemap, live cloud/typhoon imagery, observed rainfall, the forecast and official PAGASA warnings. Every item shows its source and age, and missing data is never presented as safe.

What the user decided:

- Satellite means both a satellite basemap and a near-real-time cloud overlay.
- "Reliable data" covers forecast, PAGASA warnings and observed rainfall, delivered in phases.
- Free, non-commercial providers only, with attribution.
- The assessment map gets a basemap switch; a separate Philippines-wide live weather page carries the cloud loop, rainfall and warnings.
- Scout cites the new feeds.
- The website and its data work offline on the resident's device. A 14-day forecast is kept from the last time the device was online, and new data syncs automatically when the connection returns.
- Offline storage keeps only a rounded area (about 1 km), never the exact pin or the search text. Saving is automatic.

A browser cannot detect that a connection is about to drop, so "right before disconnection" is implemented as "refresh the offline copy at every opportunity while online"; the last successful copy is what remains.

Assumptions: "reliable" means official or well-documented sources, explicit timestamps, attribution, and visible failure states, consistent with `PRODUCT.md`.

## Constraints from existing product rules

- Distinguish observed conditions, forecasts, official warnings and modeled susceptibility.
- Order: official warnings, then current conditions and forecasts, then susceptibility.
- Missing information stays unavailable; it never becomes a low-hazard or "no warning" result.
- Do not persist precise coordinates in browser storage, logs or analytics. Offline mode adds one documented exception: a 2-decimal rounded area, a short place name and the map tiles around that area (see Offline). `PRODUCT.md` is updated to state this.
- Preserve the approved globe/cloud entry, hazard palette, Scout and panel motion.
- Keyboard, screen reader, reduced motion, contrast, English and Filipino.

## Architecture (approach A: backend live-data service)

### Shared contract

`shared/live-contract.mjs` and `shared/live-contract.schema.json`, validated with AJV like `hazard-contract`. Every feed response is an envelope:

```
{
  feed: "satellite" | "forecast" | "rainfall" | "warnings",
  kind: "observed" | "forecast" | "official-warning" | "imagery",
  source: { agency, dataset, url, license },
  issuedAt: ISO-8601 | null,
  fetchedAt: ISO-8601 | null,
  status: "ok" | "stale" | "unavailable",
  data: object | null
}
```

`status` is computed on the server only.

### Server

- `server/live/satellite.mjs`: available GIBS Himawari AHI timestamps (last 12, 2 hours). Imagery is not proxied.
- `server/live/forecast.mjs`: Open-Meteo with `forecast_days=14` (daily max/min temperature, precipitation sum and probability, maximum wind, weather code). The existing inline weather code in `server/http/app.mjs` moves here.
- `server/live/rainfall.mjs`: available GIBS IMERG Early timestamps and the point value at the rounded location.
- `server/live/warnings.mjs`: PAGASA, phase 4 only, after an approved source review.
- `server/live/cache.mjs`: in-memory cache per feed and rounded location. It refreshes on demand: a request triggers a provider fetch when the cached value is older than the feed's cadence (no background timers). It serves the last good value as `stale` after the stale threshold and returns `unavailable` after the unavailable threshold. Concurrent requests for the same key share one provider request.
- `server/http/live-routes.mjs`: `GET /api/live/satellite`, `/api/live/forecast?lat&lon`, `/api/live/rainfall?lat&lon`, `/api/live/warnings`. It is wired into `createApp` with one dispatch call. `/api/weather` becomes an alias of the forecast route.
- Scout's chat handler reads from the same cache instead of calling Open-Meteo directly.

### Frontend

- `src/resident/mapBasemap.js`: Map/Satellite switch for `ResidentMap` (EOX Sentinel-2 Cloudless). Hazard layers, pin and terrain stay above the basemap.
- `src/live/LiveWeatherPage.jsx`: reached at `/?live`, the same query-flag pattern as `?demo`, so no router is added.
- `src/live/useLiveFeed.js`: one hook that fetches any feed envelope and exposes status and age.

## Sources and freshness

| Feed | Source | Cadence | Stale after | Unavailable after |
|---|---|---|---|---|
| Satellite basemap | EOX Sentinel-2 Cloudless, CC BY-NC-SA 4.0 | Yearly composite | Not applicable; labeled with its year | Tile failure: fall back to the street basemap with a notice |
| Live clouds | NASA GIBS Himawari AHI Band 13 infrared | About 10 min, newest frame 25–55 min behind (measured 2026-10-27) | 60 min | 3 h |
| Observed rainfall | NASA GIBS IMERG Early | 30 min, about 4 h latency | 8 h | 24 h |
| Forecast | Open-Meteo free tier, non-commercial | Hourly | 3 h | 12 h |
| Warnings | PAGASA (phase 4) | When issued | Bulletin expiry | Feed failing more than 1 h: "Warnings could not be checked" |

These thresholds govern the server's `status` while the device is online. When the device is offline, the stored bundle is shown under the rules in "Ageing offline" instead: a 14-day forecast remains usable, but is always labeled with its issued time and the offline state.

Phase 1 begins by confirming the exact GIBS layer identifiers, supported tile matrix sets and latency with `npm run live:check`. If Himawari is not available in a projection MapLibre can render, the fallback option is presented to the user before implementation continues.

The non-commercial licensing status of every provider is recorded in `docs/live/providers.md` so that a future commercial deployment knows which providers to replace.

## Data flow

1. The browser requests `/api/live/satellite`, receives the available timestamps and loads tiles directly from GIBS as an animated loop.
2. Point requests round latitude and longitude to 2 decimals (about 1 km) before the cache key and the provider call. Nothing is written to browser storage. Logs record the feed name and outcome, never coordinates.
3. Scout reads the same cached envelopes for the same rounded point.

Every card and layer shows: agency, dataset, kind (observed, forecast or official warning), issued time and "updated X min ago". Display order: warnings, then forecast and rainfall, then imagery, then susceptibility.

## Error handling

- Provider calls: 8 s timeout, one retry, then the last good value with the computed status.
- A provider response with an unexpected shape becomes `unavailable` and logs `live_feed_invalid` with the feed name only.
- Imagery tile failure: hide the overlay and show "Live clouds unavailable, last image HH:MM". The map keeps working.
- Basemap failure: revert to the street basemap and say so.
- Stale: keep the card, add an amber "Stale, X h old" label and show the issued time.
- Unavailable: grey card, "Could not be checked" and the source. A failed warnings feed never renders as "No warnings".
- Reduced motion: the loop does not autoplay. Slow connection (Network Information API when available): fewer frames. Cards work without WebGL.
- Scout repeats stale or unavailable status with the source and time, and never converts a missing warning into a safety statement.

## User interface

### Assessment map

- A Map/Satellite toggle beside the existing map controls. Keyboard operable, visible focus, remembered for the session only.
- On satellite, hazard fills get outlines and keep their transparency. The pin gets a halo for contrast.
- Caption: "Satellite: Sentinel-2 Cloudless 2023, not live".

### Live weather page

- Top: warnings banner. Before phase 4 it shows a grey "Official warnings not yet connected" card.
- Main: a Philippines map with Himawari clouds over the satellite basemap, play/pause, time scrubber, "updated X min ago" and a rainfall toggle with a legend.
- Side panel on desktop, stacked on mobile: the forecast for the pinned location, or "Choose a location", which reuses the header search.
- "Back to my assessment" returns without clearing the pin or the assessment.
- English and Filipino labels. Severity is text, not color alone.

### Header

A "Live weather" link. A warning badge appears in phase 4.

## Offline (approach A: Workbox service worker plus offline bundle)

### Scope

Available offline: the app, the 14-day forecast, last warnings, last rainfall reading, latest cloud image as a still, hotlines (already bundled from `data/hotlines/batangas.json`), the hazard result, and map tiles (street, satellite, hazard) at zoom 10–15 within about 5 km of the rounded area. The tile budget is 30 MB; zoom 15 is dropped first if the area exceeds it. There is no live loop offline. Scout requires a connection.

### Components

- `server/live/offline-bundle.mjs` and `GET /api/offline-bundle?lat&lon`. Coordinates are rounded to 2 decimals before any use. Response:

  ```
  {
    bundleVersion, createdAt,
    area: { lat2, lon2, placeName },
    feeds: { forecast, warnings, rainfall, satellite },  // live envelopes
    assessment,                                           // hazard result only, no coordinates
    tiles: { basemap: [urls], satellite: [urls], hazards: { ... }, cloudStill: url }
  }
  ```

  The assessment is computed for the exact pin at request time. Only the result and its provenance are stored. Logs record outcome and size only.
- `vite-plugin-pwa` (Workbox) in `vite.config.js`: precached app shell and a web app manifest for home-screen install.
- `src/offline/sw-tiles.js`: service-worker tile caching, including PMTiles range requests.
- `src/offline/offlineStore.js`: an IndexedDB wrapper with `saveBundle`, `getBundle` and `clear`. It holds exactly one bundle and discards data it cannot parse or whose version is unknown.
- `src/offline/useOfflineSync.js`: sync triggers and status (`online | offline`, `savedAt`, `syncing`, `error`).
- `src/offline/OfflineStatus.jsx`: the header status line, the install link where supported, and "Delete offline data".
- `useLiveFeed`, `useHazardAssessment` and the hotlines code fall back to the stored bundle when the network fails, so existing screens need no separate offline versions.

### PMTiles risk

PMTiles uses HTTP range requests, and the Cache API does not store partial responses by default. The first offline task proves that `sw-tiles.js` can cache and serve the needed byte ranges, keyed by URL plus range. If it cannot, the server instead produces a small PMTiles extract per rounded area (a bbox extract from the published archive), and the bundle lists that file.

### Sync

- Triggers: app open, the browser `online` event, and every 30 minutes while open, only when a location is selected. One sync at a time. Background Sync is not relied on.
- All or nothing: fetch the bundle, download the tiles into `tiles-<bundleVersion>`, then save to IndexedDB, switch the active cache and delete the old one. Any failure discards the partial work and keeps the previous copy ("Couldn't update, still using copy from HH:MM").
- Changing location replaces the stored area only after the next successful sync.
- Request `navigator.storage.persist()`. If quota is insufficient, save the bundle without tiles and show "Saved without maps, low storage".

### Ageing offline

- Forecast: past days are hidden. Each day shows "Forecast issued <date time>, you're offline". After the last day, the card shows "Forecast expired".
- Warnings: shown with the issued time and "Saved warnings, newer ones may exist. Listen to radio/PAGASA." Past their own end time they show "expired", never "no warnings".
- Rainfall and clouds: "Last observed HH:MM".
- Hazard result: remains valid, labeled with its release date.
- On reconnect: sync immediately, update the cards and show "Back online, updated HH:MM".

### Privacy

- Stored: the rounded area, place name, bundle and tiles for about 5 km. Never stored: the exact pin or search text.
- Shown beside the delete control: "This device keeps maps and weather for the area around <place> so it works without signal."
- "Delete offline data" clears IndexedDB and all tile caches. It is available from the status menu and the footer.

### Offline errors and UI

- Service worker unsupported (old browser, private mode): the site works online and the status line says "Offline mode not supported on this browser".
- Corrupt or old-format bundle: discard it, fetch fresh, show a notice.
- Offline with no bundle: "No offline copy yet, connect once with a location selected", plus hotlines.
- Scout offline: "Scout needs a connection. Here's what was saved:" with links to the cards.
- Status line states: "Offline-ready, saved HH:MM", "Offline, using copy from HH:MM", "Syncing", "Couldn't update". Text plus icon, announced to screen readers, in English and Filipino.
- Live weather page offline: the cloud still with "Last image HH:MM, offline" and a scrollable 14-day forecast strip.

## Testing

- Unit (`tests/live/*.test.mjs`, `node --test`): each adapter is tested against recorded samples (valid, malformed, empty). Cache tests use a fake clock for ok/stale/unavailable transitions, request sharing, and timeout plus retry. Tests also cover coordinate rounding and confirm that logs contain no coordinates.
- Contract: every response and fixture validates against `live-contract.schema.json`.
- Playwright (`tests/live-*.spec.mjs`, tiles stubbed): basemap toggle, loop controls, reduced motion, stale and unavailable cards, "Warnings could not be checked", attribution for EOX, NASA and Open-Meteo, and the pin preserved through a live-page round trip.
- Scout: fixture envelopes with stale or unavailable status yield answers that name the status and source and contain no safety declaration. Ollama is stubbed.
- Offline unit tests: bundle shape, rounding and absence of coordinates, the 30 MB budget dropping zoom 15 first, `forecast_days=14`. `offlineStore` save/read/clear, single bundle, corrupt and old-format data discarded. Sync with a fake clock and network: open, reconnect and 30-minute triggers; failure keeps the previous copy; location change replaces the area only on success. Ageing rules: past days hidden, expiry, warnings never "no warnings".
- Offline Playwright (`context.setOffline(true)`): load online with a pin, go offline, reload, and the app, forecast, warnings, hotlines, hazard result and cached tiles render. Offline with no bundle shows the empty state plus hotlines. Reconnect triggers sync and the notice. Delete clears storage. PMTiles hazard tiles render from cache. IndexedDB contains no precise coordinates or search text.
- No live network in default tests. `npm run live:check` probes the real providers manually.

## Phases

Each phase exits only when `npm test`, `npm run test:e2e`, `npm run lint` and `npm run build` pass and the user approves. From phase 2 onward, the offline tests must also pass, and each new feed is added to the offline bundle.

1. Satellite: live contract, cache, EOX basemap toggle, GIBS Himawari loop page. Exit: the real GIBS layer is confirmed by `live:check`.
2. Offline and 14-day forecast: first the PMTiles caching proof (or the extract fallback), then the PWA, offline bundle, sync, status UI and delete. Open-Meteo moves into `server/live` with 14 days, plus the `/api/weather` alias and stale states. Exit: `PRODUCT.md` no longer lists forecast as unavailable and documents the offline storage exception.
3. Rainfall: IMERG overlay and the point value. GIBS provides imagery only, so the point value needs IMERG data access (NASA Earthdata, free account). If that access is not workable, phase 3 ships the overlay only and the point card shows "unavailable"; this choice is confirmed with the user at the start of the phase.
4. Warnings: a written PAGASA source review in `docs/live/pagasa-source-review.md` (feed, terms, format, update behavior). Implementation starts only after the user approves the review.
5. Scout: grounded in all feeds, with citation and status rules. Online only; offline it shows the saved-data message.

## Out of scope

Paid providers, historical storage, push/SMS alerts, accounts, satellite-derived flood extent, more than one offline area, Background Sync while the app is closed, an animated cloud loop offline, offline Scout, and a server that keeps serving residents when it loses internet.

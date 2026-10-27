# ADYA Live Satellite and Live Data Design

Date: 2026-10-27
Status: Draft for review

## Intent

Residents see current conditions alongside long-term susceptibility: a satellite basemap, live cloud/typhoon imagery, observed rainfall, the forecast and official PAGASA warnings. Every item shows its source and age, and missing data is never presented as safe.

What the user decided:

- Satellite means both a satellite basemap and a near-real-time cloud overlay.
- "Reliable data" covers forecast, PAGASA warnings and observed rainfall, delivered in phases.
- Free, non-commercial providers only, with attribution.
- The assessment map gets a basemap switch; a separate Philippines-wide live weather page carries the cloud loop, rainfall and warnings.
- Scout cites the new feeds.

Assumptions: "reliable" means official or well-documented sources, explicit timestamps, attribution, and visible failure states, consistent with `PRODUCT.md`.

## Constraints from existing product rules

- Distinguish observed conditions, forecasts, official warnings and modeled susceptibility.
- Order: official warnings, then current conditions and forecasts, then susceptibility.
- Missing information stays unavailable; it never becomes a low-hazard or "no warning" result.
- Do not persist precise coordinates in browser storage, logs or analytics.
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
- `server/live/forecast.mjs`: Open-Meteo; the existing inline weather code in `server/http/app.mjs` moves here.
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
| Live clouds | NASA GIBS Himawari AHI infrared | About 10 min | 40 min | 3 h |
| Observed rainfall | NASA GIBS IMERG Early | 30 min, about 4 h latency | 8 h | 24 h |
| Forecast | Open-Meteo free tier, non-commercial | Hourly | 3 h | 12 h |
| Warnings | PAGASA (phase 4) | When issued | Bulletin expiry | Feed failing more than 1 h: "Warnings could not be checked" |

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

## Testing

- Unit (`tests/live/*.test.mjs`, `node --test`): each adapter is tested against recorded samples (valid, malformed, empty). Cache tests use a fake clock for ok/stale/unavailable transitions, request sharing, and timeout plus retry. Tests also cover coordinate rounding and confirm that logs contain no coordinates.
- Contract: every response and fixture validates against `live-contract.schema.json`.
- Playwright (`tests/live-*.spec.mjs`, tiles stubbed): basemap toggle, loop controls, reduced motion, stale and unavailable cards, "Warnings could not be checked", attribution for EOX, NASA and Open-Meteo, and the pin preserved through a live-page round trip.
- Scout: fixture envelopes with stale or unavailable status yield answers that name the status and source and contain no safety declaration. Ollama is stubbed.
- No live network in default tests. `npm run live:check` probes the real providers manually.

## Phases

Each phase exits only when `npm test`, `npm run test:e2e`, `npm run lint` and `npm run build` pass and the user approves.

1. Satellite: live contract, cache, EOX basemap toggle, GIBS Himawari loop page. Exit: the real GIBS layer is confirmed by `live:check`.
2. Forecast: Open-Meteo moved into `server/live`, the `/api/weather` alias, stale states. Exit: `PRODUCT.md` no longer lists forecast as unavailable.
3. Rainfall: IMERG overlay and the point value. GIBS provides imagery only, so the point value needs IMERG data access (NASA Earthdata, free account). If that access is not workable, phase 3 ships the overlay only and the point card shows "unavailable"; this choice is confirmed with the user at the start of the phase.
4. Warnings: a written PAGASA source review in `docs/live/pagasa-source-review.md` (feed, terms, format, update behavior). Implementation starts only after the user approves the review.
5. Scout: grounded in all feeds, with citation and status rules.

## Out of scope

Paid providers, historical storage, push/SMS alerts, accounts, and satellite-derived flood extent.

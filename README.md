# ADYA

To run ADYA locally, including the hazards and offline-mode demos, follow [run locally](docs/setup/run-locally.md).

For another developer restoring the existing private hazard demo, follow [developer setup](docs/hazards/developer-setup.md). It covers the private data handoff, PostGIS restore, local credentials and path relocation without rebuilding geometry.

React/Vite resident assessment with Three.js and MapLibre. The Batangas pilot adds a Node API, indexed PostGIS geometry and immutable PMTiles. See docs/hazards/decisions/001-geospatial-runtime.md.

The pilot is incomplete: no real hazard release or administrative boundary is approved. Production shows unavailable states until all three source pipelines, independent GIS and deployment checks pass. A 14-day forecast (Open-Meteo), a live cloud loop (NASA GIBS Himawari) satellite-estimated rainfall (NASA IMERG) and PAGASA public alerts (CAP feed, see the [source review](docs/live/pagasa-source-review.md)) are available at `/?live`. Prepare shows general preparedness steps (English and Filipino) that have not yet been reviewed by an agency. Production builds save the selected area for offline use (service worker plus IndexedDB). Offline tests run against the build with `npm run test:e2e:production`; `npm run live:check` probes the real live providers. See [live providers](docs/live/providers.md).

Use Node 24. Run npm ci, npm run dev, npm test, npm run test:e2e, npm run test:e2e:production, npm run lint and npm run build. npm run dev:demo enables the labeled development preview at /?demo; production excludes it even when built in demo mode.

For source-backed hazards in the Vite preview, add `VITE_HAZARD_SERVICE_URL=http://127.0.0.1:4180` to `.env.local`. Start the [private local database](docs/hazards/local-testing.md#repeat-the-database-check), then run `npm run hazards:demo -- --runtime var/hazards/noah-demo/noah-batangas-20261028-v2/runtime.private.json --port 4180` and `npm run dev`. Vite proxies both the API and hazard archives to that server. See the [private Batangas demo report](docs/hazards/batangas-release-verification.md) for data limitations. Without this setting, Vite uses the production API on port 3001 and archive server on port 8080; they show unavailable hazards when no release is published.

Header location suggestions use the Photon API after three characters and a 400 ms typing pause, with requests spaced at least one second apart. The default is Photon's public demo service; configure `VITE_LOCATION_SUGGESTIONS_URL` at build time for a managed or self-hosted Photon endpoint before wider deployment. Typed queries go to that endpoint and are not saved in browser storage. Explicit search continues to use Nominatim, whose public service prohibits autocomplete. See [Photon usage](https://github.com/komoot/photon#demo-server) and [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/).

Read [operations.md](docs/hazards/operations.md), [source-coverage-report.md](docs/hazards/source-coverage-report.md) and [pilot-acceptance.md](docs/hazards/pilot-acceptance.md). npm run test:db requires actual PostGIS and TEST_DATABASE_URL. npm run test:import requires Docker. Missing prerequisites fail explicitly. Browser fixtures test software behavior, not Batangas GIS accuracy. Never commit credentials, private sources/reports or resident history.

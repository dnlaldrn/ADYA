# ADYA Batangas Real Hazard Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace resident production demonstrations with traceable, independently assessed NOAH-origin flood, landslide, and storm-surge results and matching versioned map products for the Batangas pilot.

**Architecture:** Retain the existing React/Vite resident interface. Add a Node service backed by spatially indexed PostGIS, an offline GDAL/Tippecanoe importer, and immutable PMTiles served by a same-origin static gateway. Publish a release only after source, assessment, map, and independent GIS validation agree; the client pins results and map sources to that release.

**Tech Stack:** Existing React 19, Vite 8, MapLibre GL JS 6, Three.js, Node test runner and Playwright; proposed additions: Node 24 service/importer, `pg`, `ajv`, `pmtiles`, PostgreSQL/PostGIS, GDAL, Tippecanoe, and a containerized Caddy gateway.

**Spec:** `docs/superpowers/specs/2026-10-04-adya-batangas-real-hazard-data-design.md`, read completely. The earlier resident risk-map and UI specifications apply only where this specification does not supersede them.

**Status (updated 2026-10-04):** Core software and private Linux staging have been implemented and tested. Original source approvals and public release remain incomplete. The task checkboxes below preserve the original implementation sequence; they are not the current completion ledger. Continue from [the release-verification continuation plan](2026-10-04-adya-release-verification-continuation.md), which records completed evidence and remaining work. See [Linux staging evidence](../../hazards/linux-staging-evidence.md) for the recorded runtime results.

## Global Constraints

- "Flood, landslide, and storm surge together, rather than a flood-only release."
- "ADYA's existing interface and hazard palette."
- "The original location search, globe zoom, and cloud transition, with direct entry to assessment and no separate location-confirmation step."
- "Automatic building detail as the user zooms, top-down by default with manual tilt."
- "The existing animated Scout character and collapsible assessment panel with its attached arrow and smooth motion."
- "Do not publish a guessed conversion from SSA identifiers to meters."
- "General LiPAD access instructions do not authorize every individual dataset; metadata and terms for the actual selected files govern their use."
- "Coverage is independent of colored zones:"
- "Do not average or silently select a class."
- "Coordinates belong in the request body, not URL query parameters."
- "All three results appear even when one fails."
- "Changing zoom or camera pitch never changes the assessed point, scenario, or classification."
- "One susceptibility fill is visible at a time; all three sidebar results remain available independently."
- "The assessment panel remains mounted when collapsed, preserving location, layer selection, view, and Scout context."
- "Unavailable warnings must never be phrased as no active warnings."
- "`?demo` alone must not enable production fixtures."
- "Logs exclude precise coordinates, addresses, and request bodies."
- "The service processes coordinates transiently and does not persist resident location history."
- "The pilot does not include volcanic or earthquake assessment."
- "Preparedness material remains explicitly unavailable until source-reviewed content exists."
- "This pilot does not add a generative model or automatically publish new safety guidance."
- "If any dataset fails source validation, report the precise blocker and retain the pilot's incomplete status rather than quietly reducing its scope."

Deferred integrations remain deferred: weather, warning feeds, satellite rainfall, extra provinces, new terrain, accounts, saved locations, alerts, vulnerability prediction, custom modeling, scenario comparison, and a generative Scout service.

## Review Focus

1. A classified feature overlaps undocumented coverage or explicit nodata: preserve the candidates and report unavailable/ambiguity rather than returning a reassuring class. Test in Task 4.
2. Landslide files have different subtypes, schemas, or absent applicability evidence: preserve component provenance and do not relabel the merged family rain-induced or infer debris-flow coverage. Test in Tasks 1 and 4.
3. A reset, retry, or explicit refresh races an old response and a newly published release: never mix locations, classifications, or tiles. Test in Task 7.
4. Hazard archive requests fail after the basemap has loaded, or one hazard query fails: expose independent layer/result errors and keep usable text. Test in Tasks 5, 7, and 8.
5. Production is opened with `?demo`, has no current release, or lacks dataset timestamps: never substitute fixtures, fabricated freshness, or low classifications. Test in Tasks 6, 8, and 10.

## Repository findings and scope boundaries

Inspected on 2026-10-04 in `E:\USER\Downloads\ADYA\ADYA`, branch `yrish-feature`. There are existing modified and untracked application/specification/test files. Preserve them; do not reset, overwrite earlier plans, or stage unrelated work. No repository or ancestor `AGENTS.md` was found during inspection.

| Existing file | Actual responsibility and integration point |
| --- | --- |
| `src/App.jsx` | Lazy-loads EarthHero, CloudTransition, and ResidentAssessment. Owns location/language/phase and reset. Currently imports demoLocation and permits unconditional `?demo` entry. |
| `src/components/Earth/Earthhero.jsx` | Three.js globe plus HTML search; direct public Nominatim search, first result, optional geolocation, `onLocated({lat,lon,label})`. This is the active entry, not ResidentEntry. |
| `src/components/Clouds/Cloudtransition.jsx` | Existing zoom/cloud handoff, default 1800 ms delay and 4200 ms duration, WebGL fallback and disposal. Preserve the choreography and reduced-motion bypass in App. |
| `src/resident/ResidentAssessment.jsx` | Owns layers, automatic mode, collapse; mounts map and panel continuously with `inert`/`aria-hidden`. Add release/request ownership here. |
| `src/resident/assessment.js` | Generic zoom/layer/bilingual helpers mixed with demo conditions, hazards, times, locations, and demo-only Scout answers. Separate those responsibilities. |
| `src/resident/ResidentMap.jsx` | MapLibre worker integration, OpenFreeMap style, generated demo sources, fixed demo legends, pin, building extrusions from zoom 15, manual tilt, ResizeObserver, map inspection and retry. Replace hazard sources without replacing the map. |
| `src/resident/demoGeometry.js` | Invented Quezon City cells and boundary; must have no real-route imports or sources. |
| `src/resident/AssessmentPanel.jsx` | Fixture rows, hardcoded sample times/details, Prepare empty state, Scout timer/conversation and focus handling. Accept validated data through props. |
| `src/resident/ScoutCharacter.jsx`, `src/components/Duck/Duckcharacter.jsx` | Existing animated duck with reduced-motion and hidden-render handling; preserve. |
| `src/resident/resident.css` | Current palette/layout, attached panel arrow, 320 ms collapse and reduced-motion styles. Make only additive factual-state/legend/detail adjustments. |
| `src/resident/ResidentEntry.jsx` | Unused demo search/confirmation component. It must not become the production entry or reintroduce confirmation. Keep it demo-only if retained. |
| `tests/assessment.test.mjs` | Five Node unit tests, including two assertions tied to fixtures and sample regional forecast. Update these intentionally. |
| `tests/resident.spec.mjs` | Nine browser journeys, predominantly `/?demo`, external basemap/buildings, mocked Quezon City geocoder. Retain interaction assertions and introduce deterministic API/map fixtures expressly for tests. |
| `scripts/capture-resident.mjs` | Screenshot script hardcodes `?demo` and `.impeccable/review`; adapt for real validation locations and an explicit test/demo environment. |
| `package.json`, `vite.config.js`, `eslint.config.js`, `playwright.config.mjs` | Client-only scripts/config. `npm test` currently runs only `tests/assessment.test.mjs`; Playwright uses Chrome at port 5173 and a Vite dev server. No API proxy, backend scripts, database, importer, or deployment exists. |

Existing commands: `npm run dev`, `npm test`, `npm run test:e2e`, `npm run lint`, `npm run build`, `npm run preview`. These were inspected, not executed for this planning task. Historical verification documents describe demo delivery and are not real-data acceptance evidence.

Detected tools: Node `v24.21.0`, npm `11.19.0`, Python `3.14.8`. `docker`, `ogr2ogr`, `tippecanoe`, and `psql` were not found on PATH. The plan therefore uses Linux containers for geospatial tools and deployment; running backend/import checks requires Docker Desktop with Linux containers or an equivalent Linux runner. Do not assume this host already supplies it.

`PRODUCT.md` and earlier plans still mention confirmation, nationwide scope, and demonstration behavior. Update their relevant context in Task 10 to the pilot specification; do not use those older statements to override this plan's source of truth. The old Homepage/MapPanel/InfoPanel/ChatPanel/Directionpage components are outside the active resident route and need no redesign.

## Architecture decisions and evidence gates

This is one coordinated plan because a publishable release requires the registry, assessment geometry, tiles, and client to agree. Backend/importer and client work may be reviewed independently, but neither is a standalone completed pilot.

- **Assessment store:** PostGIS geometry columns in EPSG:4326, GiST indexes, release-scoped parameterized queries. Use `ST_Covers` for administrative eligibility/coverage and geometry `ST_Intersects` for boundary-inclusive feature matching. Keep reprojected source-resolution geometry separate from tile geometry; no client classification from rendered features. These operations and index behavior are documented in [PostGIS ST_Covers](https://www.postgis.net/docs/manual-3.5/en/ST_Covers.html) and [ST_Intersects](https://postgis.net/docs/ST_Intersects.html).
- **Importer:** Node CLI in a Linux container invokes GDAL for inspection/reprojection/vector export, then stores geometry/attributes and exports display products. Use supported vector inputs only after inspecting the acquired source format. Invalid geometry is quarantined by default; repairs require recorded reviewed changes, never automatic acceptance. [GDAL ogr2ogr](https://gdal.org/en/stable/programs/ogr2ogr.html) documents transformation and make-valid behavior.
- **Map packaging:** Tippecanoe produces one immutable PMTiles archive per accepted source component and one for eligibility/coverage context. It supports PMTiles output; MapLibre consumes those archives through the `pmtiles` protocol. Derive source layers, zoom limits and display mapping from import products, never fixed demo classes. See [Tippecanoe](https://github.com/felt/tippecanoe) and [Protomaps MapLibre integration](https://docs.protomaps.com/pmtiles/maplibre).
- **Deployment:** Proposed single Linux host with Caddy serving Vite `dist`, immutable `/hazard-products/...` artifacts, and proxying `/api/...` to Node; PostGIS is private. An offline importer profile writes candidates using separate database credentials. PMTiles HTTP range delivery is a deployment acceptance check, not assumed infrastructure. Hosting account/domain selection remains an operational prerequisite; this plan does not select or publish to an unprovided account.
- **Dependencies:** Add only `pg`, `ajv`, and `pmtiles` to npm dependencies. Use native Node HTTP, fetch, child-process, filesystem and test APIs. Pin container images, GDAL version, Tippecanoe revision and npm dependencies during implementation after verifying compatible builds; no unverified digest/version is invented here.
- **Data ownership:** `data/hazards/registry/` stores versioned reviewable source records/evidence references. Raw downloads, retained documents when redistribution is restricted, quarantine, build candidates, and deploy artifacts live under ignored `var/hazards/`. Private source documents are retained in operator storage and exposed only to the extent the applicable terms permit.

No verified source files, classifications, licenses, scenario definitions, boundary, or coverage geometry were found in the repository. Implement infrastructure with unmistakably synthetic test-only records; acquiring and reviewing actual data is a separate mandatory step within Tasks 1 and 10. A software test pass cannot satisfy that evidence gate.

### Required source decisions before a candidate can be accepted

| Evidence | Required resolution; missing evidence behavior |
| --- | --- |
| Flood | Acquire Batangas 100-year rainfall-return source and demonstrate alignment to `ph_fh_100yr`. No substitute return period. |
| Landslide | Verify shallow/structurally controlled source components and applicability of debris-flow/alluvial-fan layers. Record exactly what was found, absent, unverified, or inapplicable. No archive listing proves debris-flow coverage. |
| Storm surge | Demonstrate alignment to `ph_ssh_ssa4` and reconcile the actual documented scenario meaning. Unresolved height/advisory conflicts block that component. |
| Batangas boundary | Acquire a verified administrative geometry with publisher, checksum/version, date, terms and provenance; record how coastline/islands/boundary cases are represented. No rectangle or text filter. |
| Coverage/nodata | Store independent coverage evidence and its exact spatial applicability, known nodata, absence semantics and documented overlap/aggregation rules. Unknown rules stay unknown. |
| Attributes | Enumerate original class fields and values actually present, subtypes, documented meanings, display mappings and severity order. Unknown values are unsupported data. |
| Reuse | Retain actual file-specific metadata/license documents, record publisher versus distributor, terms and attribution before any redistribution. Unknown or conflicting terms block release. |
| Input format | Confirm supported vector layers/CRS/attributes. If the acquired source is raster or otherwise unsupported, quarantine it and review an additional adapter before proceeding; do not silently polygonize or swap data. |

Dataset date, publisher version, or resolution may be explicitly unknown where the source omits them. Scenario meaning, reuse authority, coordinate interpretation, and class mapping cannot be guessed to clear a gate. Partial coverage can pass with documented limitations; no verified coverage at every point is promised.

## File map and shared interfaces

Paths below are proposed additions unless identified as existing. Keep JavaScript ESM and `.mjs` for Node/test entry points; the project does not currently use TypeScript.

| Files | Responsibility |
| --- | --- |
| `shared/hazard-contract.schema.json`, `shared/hazard-contract.mjs` | API/source-record schemas, runtime validation and JSDoc types shared by browser/service/import tools. |
| `data/hazards/registry/README.md`, `docs/hazards/source-coverage-report.md` | Evidence workflow and per-hazard blocker/approval report; actual approved JSON records added only when evidence exists. |
| `server/db/migrations/001-hazard-releases.sql`, `server/db/migrate.mjs`, `server/db/pool.mjs` | Immutable releases/components, indexed eligibility/coverage/features, migration and connection lifecycle. |
| `tools/hazards/source-review.mjs`, `tools/hazards/import-release.mjs`, `tools/hazards/build-products.mjs`, `tools/hazards/publish-release.mjs` | Review, candidate import, map products/validation, atomic publication CLIs. |
| `server/hazards/registry.mjs`, `server/hazards/store.mjs`, `server/hazards/assess.mjs`, `server/hazards/releases.mjs` | Source gate, spatial queries, independent result policy and release lifecycle. |
| `server/http/app.mjs`, `server/http/logging.mjs`, `server/index.mjs` | Two public API endpoints, privacy-safe diagnostics and service boot. |
| `src/resident/hazardApi.js`, `src/resident/assessmentSession.js`, `src/resident/useHazardAssessment.js` | Client transport, tested request identity/state transitions and React lifecycle adapter. |
| `src/resident/mapProducts.js`, `src/resident/presentation.js`, `src/resident/scout.js` | Versioned MapLibre overlays, result/legend/detail presentation, deterministic grounded explanation. |
| `src/resident/demo/fixtures.js`, `src/resident/demo/DemoAssessment.jsx` | Development-only demonstration entry and fixture composition, including demo geometry imports. |
| `deploy/compose.yaml`, `deploy/Caddyfile`, `deploy/api.Dockerfile`, `deploy/importer.Dockerfile`, `.env.example` | Local/production topology, build/runtime config and offline toolchain. |
| `tests/hazards/*.test.mjs`, `tests/hazards/fixtures/*`, `tests/helpers/hazard-fixtures.mjs` | Synthetic geometry/contracts/service/client test infrastructure, never production inputs. |
| `tests/real-hazards.spec.mjs`, `tests/production-fixtures.spec.mjs` | Real-route browser contracts and production build isolation checks. |
| `playwright.production.config.mjs`, `tests/helpers/map-fixtures.mjs` | Isolated built-production browser server and deterministic range-capable map/building fixtures. |
| `data/hazards/validation/<releaseId>/cases.json`, `docs/hazards/validation/<releaseId>.md` | Versioned real-source expectations/provenance and independent GIS review; created only from accepted evidence. |

### Contract choices (implementation names, not invented source facts)

- Keep existing machine hazard IDs `flood`, `landslide`, `surge`; `surge` means storm surge. The spec does not prescribe wire literals. API states use `available`, `unavailable`, `error`; loading is local only.
- `AssessmentRequest = {latitude:number, longitude:number, releaseId:string}`. Strict JSON numeric finite values, latitude [-90,90], longitude [-180,180]; no string coercion. GeoJSON/PostGIS order is longitude then latitude. Reject malformed requests with HTTP 400.
- `ReleaseManifest = {releaseId, publishedAt, pilotBoundary, hazards, updateWarning}`. `pilotBoundary = {datasetId, datasetVersion, source, product}`. `hazards` contains exactly the three IDs; each entry has `{datasetId, datasetVersion, scenario, sourceRecords, products, legend, limitations}`. `products` describes per-component archives plus coverage/nodata products. `updateWarning` is nullable, versioned operator information with its actual recorded time.
- `MapProduct = {datasetId, componentId, url, sha256, sourceLayer, minzoom, maxzoom, attribution, importedAt}`. URL includes release and dataset identity: `/hazard-products/<releaseId>/<datasetId>/<componentId>.pmtiles`; boundary/coverage records follow the same convention. Archive attributes include component/feature IDs, original class/subtype, and approved `displayClass`, not a fabricated numeric severity.
- `LegendEntry = {displayClass, label, order, paletteKey, sourceValues, subtype}`. Order and class meaning require documented mappings; paletteKey merely selects an existing ADYA color. Unknown source severity ordering blocks legend acceptance, rather than assigning one by appearance.
- `AssessmentResponse = {point:{latitude,longitude}, releaseId, assessedAt, hazards:HazardResult[]}`. Results are stable ordered `[flood,landslide,surge]`; the service returns all three even when a query fails.
- `HazardResult` contains every field in the spec's API table: `hazardId`, `state`, `reason`, `classification`, `sourceClassifications`, `datasetId`, `datasetVersion`, `scenario`, `informationType`, `coverageStatus`, `source`, `datasetDate`, `importedAt`, `assessedAt`, `resolution`, `limitations`. `informationType` is exactly `Modeled susceptibility`. `classification` is a documented display string or null. Unknown publisher dates/resolution/version use null plus an explicit source limitation; an immutable ADYA datasetVersion is always present for an accepted package.
- `sourceClassifications` is an array of `{componentId,datasetId,datasetVersion,featureId,subtype,values,source}` preserving original field/value objects and contributing feature identities. A landslide package can contain several source components with distinct metadata. Its top-level identity versions that component set; it must not invent one publisher date/resolution when components differ. Show component detail and a null aggregate field where necessary.
- `scenario = {id, meaning, evidenceRef}`; component-specific meanings also remain in source records. `source = {publisher, originalReference, distributor, attribution}` with nullable distributor. Never copy mirror distributor into publisher.
- `coverageStatus` wire values: `supported_at_point`, `explicit_nodata`, `unverified_at_point`, `outside_pilot`. Proposed `reason` codes: `outside_pilot`, `explicit_nodata`, `coverage_unverified`, `absence_semantics_unverified`, `ambiguous_overlap`, `unsupported_classification`, `source_unavailable`, `query_failed`; null when no reason applies. Ambiguity is `unavailable` with null classification and retained candidates.
- `SourceRecord` versions each component and contains the complete spec evidence checklist plus `publisherVersion` (nullable independently of immutable ADYA datasetVersion), `approval`, `evidenceRefs`, `coverage`, `classMapping`, `rules`, and `limitations`. Rules are reviewed declarative policies: null means no documented rule. `rules` records `noIntersectionClass`, `overlapResolution`, and `nodataPrecedence`, each with its evidence; do not evaluate arbitrary source-provided code.
- Missing/unknown/unavailable release: HTTP 503 `{error:{code:'release_unavailable',retryable:true,releaseId}}`; null releaseId for no current manifest. Never fall forward to the current release. Old published releases stay addressable for pinned sessions. Service unavailable or transport failure is distinguishable from a legitimate per-hazard unavailable result.
- Browser props: `ResidentMap` receives `release`, `assessment`, and independent map-product status in addition to its existing control props; `AssessmentPanel` receives `session`, `onRetry`, `onRefresh`, and the existing location/language props. Neither owns a separate manifest fetch.

### Planned command definitions

These are additions for execution, not existing commands or commands run during planning. Configure the importer container with repository working directory `/workspace`, required tools, separate test database credentials, read-only source mounts and writable ignored candidate/report storage.

| npm script | Definition |
| --- | --- |
| `test` | `node --test tests/assessment.test.mjs tests/hazards/*.test.mjs` |
| `test:db` | `node --test tests/hazards/store.test.mjs` |
| `test:import` | `docker compose -f deploy/compose.yaml --profile tools run --rm importer node --test tests/hazards/import.test.mjs tests/hazards/products.test.mjs tests/hazards/publication.test.mjs` |
| `db:migrate` | `node server/db/migrate.mjs` |
| `api:dev` / `api:start` | `node --watch server/index.mjs` / `node server/index.mjs` |
| `hazards:review` | `node tools/hazards/source-review.mjs` |
| `hazards:import` | `docker compose -f deploy/compose.yaml --profile tools run --rm importer node tools/hazards/import-release.mjs` |
| `hazards:tiles` | `docker compose -f deploy/compose.yaml --profile tools run --rm importer node tools/hazards/build-products.mjs` |
| `hazards:validate` | `docker compose -f deploy/compose.yaml --profile tools run --rm importer node tools/hazards/validate-release.mjs` |
| `hazards:publish` | `docker compose -f deploy/compose.yaml --profile tools run --rm importer node tools/hazards/publish-release.mjs` |
| `test:e2e:production` | `playwright test --config playwright.production.config.mjs` |
| `dev:demo` | `vite --mode demo`; `.env.demo` contains only `VITE_ENABLE_DEMO=true`, and the independent DEV guard still prohibits production fixtures. |

Task 2 owns command/runtime configuration; subsequent tasks create their entry points. Task 7 creates `.env.demo`. Task 10 creates the production Playwright config, whose webServer builds in demo mode and serves `vite preview --host 127.0.0.1 --port 4174`; it does not reuse the dev server. Integration files should separate tool-mocked unit cases from tool-dependent cases using explicit test environment configuration, and a required integration run fails when its tool/runtime is absent.

## Task 1: Source registry, evidence workflow, and contracts

**Files:** Create shared contract files, `server/hazards/registry.mjs`, `tools/hazards/source-review.mjs`, registry README/source-coverage report, `tests/hazards/contracts.test.mjs`, `tests/hazards/registry.test.mjs`, `tests/helpers/hazard-fixtures.mjs`; modify `package.json`, `package-lock.json`.

**Interfaces:** Produce `validateManifest(value): ReleaseManifest`, `validateAssessment(value): AssessmentResponse`, `validateSourceRecord(value): SourceRecord` (throw typed validation error); `reviewSource(record, evidence): {approved:boolean, blockers:string[]}`. Fixtures expose `syntheticSource(overrides)` and `syntheticManifest(overrides)`, explicitly labeled synthetic with no claims about Batangas classes or licenses.

- [ ] **Step 1: Write failing contract and source-gate tests.** Include every required API field, null unknown timestamps, exactly three hazards, immutable IDs, publisher/distributor distinction, unknown classes, absent rule evidence, and subtype applicability. Representative assertions:

  ```js
  assert.throws(() => validateManifest(syntheticManifest({ hazards: [] })));
  assert.equal(reviewSource(syntheticSource({ scenario: { id: 'ph_ssh_ssa4', meaning: null } }), []).approved, false);
  assert.equal(reviewSource(syntheticSource({ reuseTerms: null }), []).approved, false);
  assert.equal(reviewSource(syntheticSource({ coverage: { evidenceRefs: [] } }), []).approved, false);
  assert.equal(reviewSource(syntheticSource({ debrisFlowApplicability: 'unverified' }), []).approved, false);
  ```

  Last assertion applies when a record claims that subtype as applicable/included; a documented partial package must disclose unknown/missing subtype coverage rather than fabricate a component. Test that unknown publisher date/version is allowed explicitly when the rest of the source gate is satisfied.
- [ ] **Step 2: Run** `node --test tests/hazards/contracts.test.mjs tests/hazards/registry.test.mjs`. Expect missing-module failures initially.
- [ ] **Step 3: Implement schemas and registry gate.** Add `ajv` and `pg` dependencies, expand `npm test` to `node --test tests/assessment.test.mjs tests/hazards/*.test.mjs`. Map all contract fields to evidence or explicit unknowns; support multiple landslide components and reviewed rules. The source-review CLI accepts `--record <path>` and `--evidence-root <path>` and emits approved/blockers plus evidence/checksum checks, never inferred metadata.
- [ ] **Step 4: Create the actual evidence inventory/report.** Start all actual sources and the boundary as unverified. During execution, inspect original publisher distributions first, acquire bytes only under verified access terms, retain documents/checksums, and reconcile scenario/classification/coverage evidence. Discovery links from the spec are leads only. If evidence is blocked, record precise missing evidence and continue synthetic infrastructure work; publication remains blocked. Include a GIS review requirement and component applicability matrix for landslide.
- [ ] **Step 5: Re-run the two test files.** Expect all assertions pass. Run the source-review CLI for any acquired records; unverified actual sources must fail with named blockers. Commit only this task's files if commits are authorized at execution time: `feat: define hazard contracts and source evidence gates`.

## Task 2: Spatial store and reproducible runtime

**Files:** Create database migration/pool files, `server/hazards/store.mjs`, deployment Compose/Dockerfiles, `.env.example`, `tests/hazards/store.test.mjs`; modify `package.json`, `eslint.config.js`, `.gitignore`.

**Interfaces:** `createStore(pool): HazardStore`; methods `getPublishedRelease(releaseId): Promise<ReleaseManifest|null>`, `getCurrentRelease(): Promise<ReleaseManifest|null>`, `isEligible(point,boundaryId): Promise<boolean>`, `queryComponent(point,releaseId,componentId): Promise<{coverage,nodata,features}>`. `point` always uses `{latitude,longitude}`. Produce `npm run db:migrate`, `npm run test:db`, `npm run test:import` and `npm run api:dev` command definitions; later tasks provide their entry points.

- [ ] **Step 1: Write failing PostGIS integration tests.** Use isolated test schema with synthetic polygons/holes/multipart; assert exact-boundary eligibility, correct lon/lat order, separate coverage/nodata queries, release isolation and geometry rejection. Tests must require `TEST_DATABASE_URL`; unavailable DB is a failed required integration check, not a reported pass/skip.
- [ ] **Step 2: Run** `node --test tests/hazards/store.test.mjs`. Expect unavailable implementation/runtime failure; record the prerequisite instead of pretending PostGIS exists.
- [ ] **Step 3: Implement runtime and migration.** Compose services `db`, `api`, `gateway` and profile `tools` service `importer`; pin validated tool/image revisions in Dockerfiles. Tables: `hazard_releases`, `source_components`, `release_components`, `pilot_boundaries`, `coverage_areas`, `nodata_areas`, `hazard_features`, `import_runs`, `current_release`. Scope geometry to immutable component/boundary versions, JSONB original attributes, GiST geometry indexes, validity/SRID constraints and foreign keys. No resident-location/history table. Unknown extent is not an empty coverage polygon. Runtime user has read-only hazard access; importer/publisher has separate credentials. Use Node ESM lint overrides for server/tools/shared and include `.mjs` checks; preserve browser rules.
- [ ] **Step 4: Start the runtime and verify.** After the missing Docker prerequisite is supplied, run `docker compose -f deploy/compose.yaml up -d db`, set `DATABASE_URL` and `TEST_DATABASE_URL` using the documented `.env.example` values, then `npm run db:migrate` and `npm run test:db`. Expect migration success and all PostGIS assertions passing. Confirm SQL index definitions and representative query plans use spatial-index filtering. Ignore `var/hazards/` and private env files without changing existing ignores. Optional scoped commit: `feat: add indexed immutable hazard store`.

## Task 3: Quarantined, versioned offline ingestion

**Files:** Create `tools/hazards/import-release.mjs`, `tests/hazards/import.test.mjs`, synthetic source fixtures; modify registry/store and `deploy/importer.Dockerfile` only as needed.

**Interfaces:** `importCandidate({releaseId,recordPaths,sourceRoot,outputRoot}, {store,runTool}): Promise<CandidateImport>`. `CandidateImport = {releaseId,componentIds,boundaryId,importedAt,status,reportPath}`. CLI accepts `--release`, `--records`, `--source-root`, `--output-root`. It accepts no resident coordinates or address input and never changes `current_release`.

- [ ] **Step 1: Write failing import tests.** Assert bad checksum, missing CRS, invalid geometry, changed source class, unverified license, unsupported raster input and missing boundary all quarantine the candidate; original attributes/subtypes survive successful reprojection; repeated import cannot overwrite an accepted component/version. Test holes/multipart, permitted explicit unknown resolution, and no coordinate inputs. Mock tool failures for unit cases, use actual GDAL/PostGIS for one end-to-end synthetic import.
- [ ] **Step 2: Run** `node --test tests/hazards/import.test.mjs`. Expect missing importer failure.
- [ ] **Step 3: Implement the importer.** Verify source-review approval and downloaded-file SHA-256 before opening data. Invoke GDAL with argument arrays, inspect real layers/CRS/fields, export reprojected GeoJSON sequences, load staged original-resolution geometry and complete original attribute objects. Do not use `-skipfailures`, undocumentated repairs, simplification, feature envelopes as coverage, or automatic CRS assumptions. Compare observed classes against reviewed mappings and validate the administrative/coverage/nodata inputs independently. Record acquisition, source, import times and tooling separately. Store failed candidates with diagnostics; no public manifests or tiles on failure.
- [ ] **Step 4: Run** `npm run test:import` (containerized GDAL/PostGIS integration plus Node unit tests). Expect the successful synthetic candidate and all quarantine cases to pass, with zero current-release mutations and unchanged previously accepted geometry. Optional scoped commit: `feat: ingest verified hazard candidates without publication`.

## Task 4: Source-resolution point assessment policy

**Files:** Create `server/hazards/assess.mjs`, `tests/hazards/assessment-policy.test.mjs`; extend `tests/hazards/store.test.mjs`.

**Interfaces:** `assessPoint({latitude,longitude,releaseId}, {store,diagnostic,clock}): Promise<AssessmentResponse>` loads published releases only; internal `assessReleasePoint(point,releaseContext,{store,diagnostic,clock}): Promise<AssessmentResponse>` runs the same policy against an immutable accepted candidate for offline validation. `releaseContext` contains `{releaseId,boundaryId,hazardPackages}` loaded by the store. `resolveComponent(matches,sourceRecord): ComponentResult`; `combineHazard(componentResults,hazardPackage): HazardResult`. Package aggregation is evidence-driven, not highest-class/default averaging. The candidate validation function is never exposed by resident HTTP endpoints.

- [ ] **Step 1: Write failing policy tests.** Synthetic class names may be `synthetic-class-a/b`, explicitly unrelated to actual source vocabulary. Core assertions:

  ```js
  assert.equal(outside.hazards.length, 3);
  assert.ok(outside.hazards.every(h => h.reason === 'outside_pilot' && h.classification === null));
  assert.equal(hazardQueriesAfterOutsideCheck, 0);
  assert.equal(unverified.reason, 'coverage_unverified');
  assert.equal(emptyWithoutSemantics.reason, 'absence_semantics_unverified');
  assert.equal(nodata.state, 'unavailable');
  assert.equal(overlap.reason, 'ambiguous_overlap');
  assert.equal(overlap.classification, null);
  assert.equal(overlap.sourceClassifications.length, 2);
  assert.equal(unknownClass.reason, 'unsupported_classification');
  assert.deepEqual(partial.hazards.map(h => h.state), ['available', 'error', 'available']);
  ```

  Add explicit coverage/classified disagreement, nodata/classified overlap with and without documented precedence, equal classes on boundaries, differing classes without an aggregation rule, holes/multipart, missing applicable landslide component, inland surge without coverage evidence, and direct use of all recorded original attributes. A no-intersection result is `little to none` only in a synthetic source whose reviewed absence rule explicitly says so. No current-data or structural-safety interpretation.
- [ ] **Step 2: Run** `node --test tests/hazards/assessment-policy.test.mjs`. Expect missing assessment module failure.
- [ ] **Step 3: Implement the policy.** The public wrapper loads the exact published release and delegates to assessReleasePoint; the offline validation wrapper loads only an accepted immutable candidate. Check verified Batangas eligibility first, then evaluate coverage/nodata and authoritative intersections per component. Use independent queries/connections or isolation that does not let a failed SQL transaction poison other hazards; gather results with settled promises. A classified feature without supporting coverage evidence remains a candidate with unavailable classification. Apply only documented rules; retain unresolved values/subtypes. Preserve package/component identities, null unknown metadata, actual assessment clock time, and source limitations in every result. Diagnostics identify release/component/feature and reason only, never the point.
- [ ] **Step 4: Run** `node --test tests/hazards/assessment-policy.test.mjs` and `npm run test:db`. Expect all policy/real PostGIS geometry cases pass. Optional scoped commit: `feat: assess points with independent coverage and ambiguity states`.

## Task 5: Map products, validation gate, and atomic publication

**Files:** Create `tools/hazards/build-products.mjs`, `tools/hazards/publish-release.mjs`, `server/hazards/releases.mjs`, `tests/hazards/products.test.mjs`, `tests/hazards/publication.test.mjs`; extend migration/store as needed.

**Interfaces:** `buildProducts(candidate,{store,runTool,outputRoot}): Promise<ProductReport>`; `validateCandidate(releaseId,{store,artifactReader,validationReport}): Promise<{publishable,blockers}>`; `publishCandidate(releaseId,deps): Promise<ReleaseManifest>`; CLI `build-products --release <id>` and `publish-release --release <id> --validation-report <path>`. Add scripts `hazards:review`, `hazards:import`, `hazards:tiles`, `hazards:publish` in package.json pointing at the four tools.

- [ ] **Step 1: Write failing product/publication tests.** Assert PMTiles decode into named source layers/classes/features, retain component IDs, clip display geometry to verified Batangas eligibility and supported coverage, include coverage/nodata visualization, and do not mutate assessment geometry. Assert missing surge approval, unresolved scenario, corrupt/missing archive, mismatched dataset hash, failed independent validation, or invalid mapped class prevents publication. Race two publishers, fail an import during product creation, and retry the same candidate: only a complete accepted release can replace the pointer, old release/artifacts remain readable.
- [ ] **Step 2: Run** `node --test tests/hazards/products.test.mjs tests/hazards/publication.test.mjs`. Expect missing implementation failure.
- [ ] **Step 3: Implement products and validation.** Export from the accepted staged import, never separate website tiles; clip tile geometry to verified eligibility/coverage with original feature/component IDs. Produce immutable PMTiles and SHA-256 inventory. Choose maxzoom/simplification using actual documented resolution and measured readability; record these display choices independently of source resolution. No class averaging, silent feature dropping, or guessed severity. Validate decoded tile samples and buffered edge tiles; tile buffering must not disclose pilot hazard geometry beyond verified coverage. Source-resolution assessment geometry remains unchanged. Record any display generalization limitations in products/source details.
- [ ] **Step 4: Implement the publication transaction.** Verify all three hazard pipelines and verified boundary, staged DB versions, persisted archive hashes and signed-off validation report. Verify range delivery against a private staging artifact mount before enabling public paths. Finalize artifacts under an immutable release path before a transaction marks the release published and changes the current pointer. Failure before pointer commit leaves the old release untouched; orphan candidates stay private. Persist privacy-safe import/update warnings and failure diagnostics. Concurrent publishers serialize on the pointer; an older candidate cannot accidentally replace a newer accepted release. Keep published artifacts/geometry available for pinned sessions.
- [ ] **Step 5: Run** `node --test tests/hazards/products.test.mjs tests/hazards/publication.test.mjs` with actual tool/container integration included in `npm run test:import`. Expect successful archive decoding, rollback/race assertions and unchanged previous release. Actual source GIS sign-off is still required before a real publish command. Optional scoped commit: `feat: publish consistent versioned assessment and map releases`.

## Task 6: Internal API and privacy-safe serving

**Files:** Create HTTP app/logging/index files and `tests/hazards/http.test.mjs`, `tests/hazards/privacy.test.mjs`; modify `vite.config.js`, `deploy/Caddyfile`, package scripts/config.

**Interfaces:** `createApp({store,assessPoint,logger,clock}): http.Server`; `createLogger(sink): {event(name,fields):void}` uses an allowlist. Add `npm run api:dev` = `node --watch server/index.mjs`, `npm run api:start` = `node server/index.mjs`.

- [ ] **Step 1: Write failing HTTP tests using native fetch against an ephemeral port.** GET current returns validated manifest or explicit retryable 503. POST checks missing release, unknown/unpublished release, strings/null/non-finite numbers, latitude 91, longitude 181 and reversed coordinate interpretation; rejects malformed JSON and coordinates passed only through a query string. A supplied old published release is served exactly even when current changes. One hazard query failure returns HTTP 200 with the other two results, not a total failed request.
- [ ] **Step 2: Write privacy tests.** Send distinctive synthetic coordinates, address-like strings and malformed bodies; capture service logs and assert no coordinate/address/body occurrence on success, invalid input or exception paths. Assert no resident data is written to database/browser storage. DB statement/bind logging, gateway access/body logging and exception serializers must not expose inputs; operator feature diagnostics remain useful.
- [ ] **Step 3: Run** `node --test tests/hazards/http.test.mjs tests/hazards/privacy.test.mjs`. Expect missing HTTP/logging implementation failure.
- [ ] **Step 4: Implement both public endpoints, bounded JSON body parsing, schema validation, sanitized errors, and response validation.** Assessments use `Cache-Control: no-store`; current manifest requires revalidation; versioned public artifacts use immutable caching. No URL point endpoint and no silent release fallback. Configure Vite `/api` and `/hazard-products` development proxies to local services. Configure Caddy API routing before SPA fallback, binary PMTiles range delivery and no request-body/precise-location logging. A absent archive returns a real error, never index.html.
- [ ] **Step 5: Re-run both files and gateway range checks.** Expect 206 with correct Content-Range/bytes for PMTiles, no SPA fallback on API/artifact failures, validated response shapes, and empty sensitive-value log scans. Document same-origin browser behavior and internal-only database access. Optional scoped commit: `feat: expose release-pinned private point assessments`.

## Task 7: Client assessment session and production fixture isolation

**Files:** Create hazardApi/session/hook modules and development-only demo modules, `tests/hazards/client-session.test.mjs`, `tests/hazards/demo-isolation.test.mjs`; modify `src/App.jsx`, `src/resident/ResidentAssessment.jsx`, `src/resident/assessment.js`, `src/resident/ResidentEntry.jsx`, existing unit tests and package scripts.

**Interfaces:** `fetchCurrentRelease({signal}): Promise<ReleaseManifest>`; `fetchAssessment(point,releaseId,{signal}): Promise<AssessmentResponse>` uses POST body. `createAssessmentSession({api,onChange}): {select(point),retry(),refresh(),reset(),dispose()}`. `Session = {requestId,point,release,phase,assessment,error}`, with phase `idle|loading_release|loading_assessment|ready|error`. `useHazardAssessment(location)` returns `{session,retry,refresh}` and disposes on unmount. Shared response validation rejects point/release mismatch. `getAutomaticLayers(zoom,layers,availability)` consumes an object of boolean availability values keyed by the existing layer IDs.

- [ ] **Step 1: Write failing unit tests with deferred promises.** Assert one release fetch per selection, assessment uses that release, retry keeps point/release (or retries manifest retrieval when no release was obtained), old responses after reset or a new selection are rejected even if abort is ignored, and manifest/assessment point mismatches are errors. Explicit refresh stages the new manifest/result together; a failed refresh retains the last coherent pair plus an error, never swaps only the tiles. No storage calls. Test malformed JSON/contracts, whole API outage and delayed individual error responses.
- [ ] **Step 2: Write development-mode and helper tests.** Production must ignore `?demo` even with `VITE_ENABLE_DEMO=true`; gate with `import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO === 'true'`. Demo is a conditionally loaded separate module. `assessment.js` retains generic/bilingual helpers but no sample records or default demonstration Scout. `getAutomaticLayers(zoom,layers,availability)` must leave unavailable weather/forecast/rainfall/warnings false at regional zoom and keep one hazard fill at most; manual choices still survive zoom.
- [ ] **Step 3: Run** `node --test tests/hazards/client-session.test.mjs tests/hazards/demo-isolation.test.mjs tests/assessment.test.mjs`. Expect missing modules/helper behavior failures.
- [ ] **Step 4: Implement session ownership in ResidentAssessment.** Fetch manifest then POST on successful selection, with no confirmation. Keeping request start at assessment mount is permitted by the spec; do not change globe/cloud sequencing merely to fetch earlier. Abort on reset/location change and use monotonic request identity as a second guard. Pass the exact session.release to map and panel; no independent child refresh. Offer retry and explicit refresh within existing surfaces. Keep map/panel mounted on collapse and preserve layers/Scout/detail state. App still owns language/phase/reset; fresh production visits always show empty globe search.
- [ ] **Step 5: Move demo dependencies behind the explicit development gate.** DemoAssessment owns fixtures and imports demoGeometry; production ResidentMap has no demo import. Move legacy ResidentEntry under the demo responsibility or remove its unused production imports. Preserve a labeled dev preview through `npm run dev:demo`; no fixture fallback when manifest/API is unavailable. Update fixture-specific unit imports and automatic forecast assertion to reflect unavailable real integrations.
- [ ] **Step 6: Re-run unit files and `npm run build`.** Expect session/race/helper tests and production build pass; bundle fixture exclusion is verified comprehensively in Task 10. Optional scoped commit: `feat: pin resident sessions to validated hazard releases`.

## Task 8: Versioned resident map and factual assessment surfaces

**Files:** Create `src/resident/mapProducts.js`, `src/resident/presentation.js`, `tests/hazards/presentation.test.mjs`, `tests/hazards/map-products.test.mjs`, `tests/real-hazards.spec.mjs`; modify ResidentMap, AssessmentPanel, assessment copy and resident.css; add `pmtiles` dependency/lockfile update.

**Interfaces:** `installMapProducts(map,manifest,{onStatus}): {dispose(),setVisible(hazardId|null)}`; `buildLegend(manifest,hazardId): LegendEntry[]`; `presentHazard(result,language): {title,label,description,details}`. Map status keyed by component/hazard uses `loading|available|error`; it is independent of point result state. `presentHazard` defaults merged landslide title to `Landslide susceptibility`.

- [ ] **Step 1: Write failing mapping/presentation tests.** Assert all manifest archives/source layers are installed with the same release, exactly one susceptibility fill is visible, unknown display class never receives a default low-colored fill, legends use approved class order/labels and no hardcoded Very high, and source unknowns render `Not supplied by source`. Preserve distinct source/import/query times and component metadata. No numeric storm-surge height is inferred from SSA4. No little-to-none legend class is invented when absent from the source mapping. A merged landslide package is titled `Landslide susceptibility`; `Rain-induced landslide` is allowed only for a verified supporting subtype/dataset.
- [ ] **Step 2: Write failing real-route browser assertions with synthetic API fixtures.** Intercept both internal API endpoints and range-capable synthetic archives; mock geocoding to a clearly synthetic test point, not an asserted real hazard classification. Assert all three rows, per-hazard loading/unavailable/error, four unavailable provider sections in their existing positions, pilot-only notice, source/scenario details and null dates. Abort a hazard archive after basemap load: show the corresponding layer error while text remains. Abort API while tiles succeed: map does not become the point result. Click unclassified geometry: never say safe or reassess the pin.
- [ ] **Step 3: Run** `node --test tests/hazards/presentation.test.mjs tests/hazards/map-products.test.mjs` and `npx playwright test tests/real-hazards.spec.mjs`. Expect missing presentation/product integration and demo-row failures initially.
- [ ] **Step 4: Replace demo sources and legends in ResidentMap.** Register PMTiles protocol once with proper lifecycle ownership; install immutable vector sources and source-layer names from the pinned manifest. When explicit refresh commits a new coherent session, remove/hide the old hazard sources before displaying the new result context; show layer loading until new archives are ready, never old tiles with new results. Add all flood/landslide/surge products, coverage/nodata neutral patterns, verified pilot-boundary context, source attribution, scenario caption and dynamic legend. Preserve existing flood/landslide colors, pin, top-down/tilt controls, extrusion threshold 15, manual/automatic controls and ResizeObserver. Extend the current palette consistently for documented surge classes without importing a NOAH visual redesign. Buildings remain basemap enhancements, not hazard/vulnerability predictions. Correct regional caption when weather is unavailable.
- [ ] **Step 5: Implement independent source error handling and feature inspection.** PMTiles fetch/MapLibre source errors identify the failing component, avoid presenting a failed empty layer as no zones, and provide layer retry without changing release or point. Disable disconnected weather controls with explanations. Map clicks show inspected feature attributes/source/scenario when available and distinguish the unchanged assessed pin; rendered inspection does not calculate a point class. Boundary context must not claim barangay detail from a province boundary. Preserve basemap attribution and text fallback.
- [ ] **Step 6: Replace AssessmentPanel fixtures with session-driven rows/details.** Preserve existing reading order, support views, focus handling, panel mounting and Prepare unavailable phases. Store selected detail identity, not a stale result object, so an explicit release refresh updates its contents without losing the selected view. Replace the global demonstration banner with a concise Batangas pilot notice naming the three hazards and incomplete coverage; no claim of comprehensive Batangas hazards. Add classification/reason/scenario/source text to existing detail surfaces, component provenance, coverage/resolution/limitations and recorded update warnings. Loading/error rows have null classification, explicit recovery, and no fake timestamps. Provider sections identify their disconnected integration; warning unavailable never becomes no active warnings. Keep reviewed guidance unavailable and do not publish new safety content/translations.
- [ ] **Step 7: Re-run targeted units/browser tests and `npm run lint`.** Expect mapped products, independent failures, all factual rows and existing layout states pass. Check long English/Filipino labels at 320 px and enlarged text before accepting CSS changes. Optional scoped commit: `feat: render real hazard layers and traceable resident results`.

## Task 9: Ground the existing Scout in validated session context

**Files:** Create `src/resident/scout.js`, `tests/hazards/scout.test.mjs`; modify AssessmentPanel Scout calls/link rendering and helper imports. Preserve ScoutCharacter/DuckCharacter unless a regression requires a specific fix.

**Interfaces:** `getScoutReply(message,{session,language}): {text:string,links:Array<{hazardId,label}>}`. Only validated response context supplies classifications, scenarios and source references; structured links open current corresponding detail views. No new service/model.

- [ ] **Step 1: Write failing Scout tests.** Inject two different synthetic classifications and assert each reply reflects only its current assessment, names scenario/publisher, and links the right source. Loading, missing, ambiguous, unsupported-class and failed states must contain no guessed level. Requests for safety guarantees, structural prediction, unsupported evacuation/rescue/medical advice and ignoring orders retain refusals. Warnings unavailable never means safety; Prepare remains unavailable. Test landslide and surge explanations, not just flood.
- [ ] **Step 2: Run** `node --test tests/hazards/scout.test.mjs`. Expect missing module failure.
- [ ] **Step 3: Implement the deterministic explainer and wire it into the existing conversation.** Replace module-level demo reads and regex-derived source-link routing with validated context plus structured links. Guard the existing delayed reply timer against location/reset/refresh identity changes. A refresh clears context-dependent old Scout answers or marks them with their old release; use clearing for this pilot. Panel collapse retains conversation/context, while reset unmounts/clears both. Preserve animated duck and reduced-motion fallback. Bilingual UI must not silently invent source scenario or safety translations; disclose missing reviewed explanations while retaining original source text.
- [ ] **Step 4: Run the Scout unit file and Scout journeys in `tests/real-hazards.spec.mjs`.** Expect actual context assertions, refusal behavior, correct detail links, pending-reply reset rejection, animation/reduced motion and collapse preservation pass. Optional scoped commit: `feat: explain validated hazard results through Scout`.

## Task 10: Independent GIS validation, production checks, and release handoff

**Files:** Create actual validation cases/report only from acquired sources; create `tools/hazards/validate-release.mjs`, `tests/hazards/validation.test.mjs`, `tests/production-fixtures.spec.mjs`, `playwright.production.config.mjs`, `tests/helpers/map-fixtures.mjs`, `docs/hazards/operations.md`, `docs/hazards/pilot-acceptance.md`; modify `tests/resident.spec.mjs`, `scripts/capture-resident.mjs`, `playwright.config.mjs`, `README.md`, `PRODUCT.md` and `package.json`.

**Interfaces:** `validateReleaseAgainstCases(releaseId,cases,{store,artifactReader}): Promise<ValidationReport>` consumes Task 4's internal assessReleasePoint for accepted candidates and its public wrapper for already published releases; CLI `--release <id> --cases <path> --report <path>` via `npm run hazards:validate`. `ValidationReport = {releaseId,inputHashes,caseResults,productChecks,gisReview,passed}`. Publication in Task 5 consumes this report; `gisReview` must identify actual independent reviewer/inspection evidence, never an automatic self-certification. This allows validation before publication without making unpublished releases resident-accessible.

- [ ] **Step 1: Write failing acceptance/production tests.** Real validation assertions compare expected original attributes/classifications/coverage reasons against the same assessment core using the internal candidate entry point and inspect decoded archive features for matched release/source identity. Assert resident HTTP cannot assess that unpublished candidate. Production browser opens `/?demo` and must start at search; no current release yields explicit unavailable/retry surfaces after selection. Use a separate production Playwright configuration/server built with `VITE_ENABLE_DEMO=true` to prove DEV gating still excludes fixtures. Inspect production bundle dependency graph/assets for demo modules/geometry and sample strings, not just URL behavior.
- [ ] **Step 1a: Run failing validation tests.** Run `node --test tests/hazards/validation.test.mjs`. Expect missing validation module failure. Test synthetic candidate input-hash mismatch, source-attribute mismatch, missing GIS sign-off, and archive mismatch explicitly; publication must reject each report.
- [ ] **Step 1b: Implement validateReleaseAgainstCases and the CLI.** Load accepted candidate context, call the exact Task 4 policy, compare case expectations/original attributes and decoded products, verify input checksums and required inspection evidence, and emit a machine-readable report with named failures. Synthetic reports remain labeled synthetic and cannot authorize a real release. Run `node --test tests/hazards/validation.test.mjs` again; expect all mismatch/success assertions pass. The production browser config and bundle isolation check are implemented in Step 4 before the full run.
- [ ] **Step 2: Build the versioned real-source validation set.** Choose interior points for every class actually present; exact edges and both sides; multiple-class overlaps; holes/multipart; explicit nodata; missing coverage evidence; coastal/inland; Batangas boundary/islands/outside cases; applicable landslide subtypes and unrecognized class tests. Record coordinates as public source-validation samples, never resident history, with feature IDs, source hashes/attributes and review evidence. Synthetic fault mutations cover unknown classes/failures that are not present in actual data and remain separately labeled. Do not invent a real nodata example if the dataset supplies none: record that absence and use synthetic tests for the policy.
- [ ] **Step 3: Conduct independent original-file GIS inspection.** Load retained original files in an independent GIS workflow, record CRS, geometry, attributes, coverage and scenario decisions for each case. Reconcile ADYA mismatches before approval. Compare to NOAH website only if source version/scenario alignment has been demonstrated; unexplained mismatches block equivalence claims and release acceptance. Complete the source/coverage report for all three hazards and administrative boundary, including unresolved blockers and applicable landslide components. If blocked, deliver the precise report and keep the pilot incomplete.
- [ ] **Step 4: Make browser tests deterministic and preserve original regressions.** Update `tests/resident.spec.mjs` to use an explicit dev demo environment or internal synthetic API fixtures instead of unconditional production demo entry. Provide a deterministic local basemap/building fixture for interaction tests so public tile outages do not decide correctness; keep live basemap/geocoder checks as separately recorded operational exercises. Retain original globe/cloud direct-entry, reset, one-fill selection, zoom-triggered buildings, default top-down/manual tilt, panel resize/arrow/motion, supporting-view/conversation preservation, focus/language and unavailable Prepare coverage. Add optional-geolocation denial/success, API/tiles outages, release refresh race, long source/place names, keyboard-only flow, narrow 320/390 px, text enlargement and reduced motion. No additional confirmation step.
- [ ] **Step 5: Run the full implementation verification.** `npm test`; `npm run test:db`; `npm run test:import`; `npm run hazards:validate -- --release <accepted-id> --cases data/hazards/validation/<accepted-id>/cases.json --report var/hazards/reports/<accepted-id>.json`; `npm run test:e2e`; `npm run test:e2e:production`; `npm run lint`; `npm run build`; `git diff --check`. All must pass with recorded output; unavailable geospatial runtime or missing real-source cases is a blocker, not a pass. `test:e2e:production` is defined here with a production-only config and isolated preview port. Use PowerShell-compatible commands and documented environment setup; placeholders above are replaced only by actual accepted identifiers.
- [ ] **Step 6: Inspect representative real-release screenshots.** Adapt `scripts/capture-resident.mjs` to take base URL and validation case ID/file, select through normal search, verify requested release and capture source/result context; no production coordinate query shortcut. Inspect desktop 1672x941/1440x900 and phone 390x844/320 px with actual available classes, partial coverage and ambiguous states. Verify readability, palette consistency, legends/labels beyond color, visible assessed pin versus nearby zones, attribution and panel arrow animation. The NOAH reference is behavioral evidence, not pixel matching. Record screenshots and measured accessibility findings in the acceptance report.
- [ ] **Step 7: Verify deployment in a staging runtime and write operations guidance.** Build Compose API/gateway/importer, restore a test DB backup, deploy immutable artifacts, test range/cache headers, simulate failed candidate import and rollback, and verify old pinned release remains served. Audit service/gateway/PostgreSQL/hosting logs and error monitoring for coordinates/address/body disclosure. Record source age/update warnings without inventing expiry. Document source review, tool pins, import/validate/publish commands, last-release recovery, immutable artifact retention, operator diagnostics and backup/restore. Validate production access/privacy of the existing public Nominatim dependency before enabling the public pilot; if it cannot pass, record the blocker and review a separate geocoding integration rather than claiming readiness.
- [ ] **Step 8: Prepare the acceptance handoff.** Update README/PRODUCT pilot context, documenting superseded confirmation/nationwide/provider statements without rewriting historical verification as real-data evidence. Include per-hazard source/coverage reports, actual validation/GIS results, consistent manifests/archive hashes, browser screenshots, privacy checks and outstanding deployment/source blockers. No publication merely because software tests pass. With all source/runtime checks satisfied, the operator may run the reviewed `hazards:publish` command and verify both public endpoints and all three products; external deployment/publication occurs only within execution authorization. Optional scoped commit: `test: verify Batangas real-data pilot and document release operations`.

## Dependency order and completion criteria

Tasks 1-2 establish contracts/runtime; Task 3 ingests candidates; Task 4 assesses source geometry; Task 5 builds and gates publication; Task 6 exposes the API. Task 7 consumes the fixed contract, Task 8 replaces maps/presentation, and Task 9 grounds Scout. Task 10 supplies independent real-source evidence and release verification. Product generation and assessment must both succeed before publication; the source/GIS gates cannot be bypassed because the client is ready.

Implementation can be exercised with synthetic records while acquisition is blocked, but that work must be labeled infrastructure validation. No production fixtures, alternative scenarios, silent subset release, fabricated source metadata, coverage rules or scenario meanings are acceptable substitutes.

Final acceptance requires all three verified hazard pipelines, a verified administrative boundary, independently checked source-resolution results, matching immutable map products, honest per-hazard unavailable/error behavior, grounded Scout and preserved resident interactions. Verified partial coverage is acceptable; unresolved source validation is incomplete pilot status.

## Plan self-review

- Specification coverage: source selection/evidence (Task 1); architecture/store (Task 2); ingestion/quarantine (Task 3); all eight assessment rules and independent failures (Task 4); map products/publication/rollback (Task 5); APIs/privacy (Task 6); direct entry/session/concurrency/demo isolation (Task 7); resident surfaces/maps/availability/attribution (Task 8); Scout/preparedness boundaries (Task 9); independent GIS, browser/accessibility, production/runtime/source gates (Task 10).
- Interface consistency: existing IDs are explicitly mapped; one validated release/point contract travels from registry through import, API, map, panel and Scout. Top-level package identity does not hide component metadata or unknown publisher versions.
- Review Focus: each of the five failure classes above has named test coverage in its owning task.
- Evidence limits: toolchain/runtime/source/GIS prerequisites are explicit. No actual dataset classifications, license approval, province coverage, source-resolution values, acquisition dates or storm-surge heights are claimed by this plan.
- Scope: application code remains untouched during planning; implementation, commits and external publication require a later execution instruction. Per-task commit titles are checkpoints, not authorization to commit the user's current dirty working tree.

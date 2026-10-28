# NOAH Hazard Scenarios Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import the official NOAH Batangas flood (5/25/100-yr), landslide and storm-surge (SSA1–4) files into the local demo and let residents switch scenarios in the panel and map.

**Architecture:** Three new offline steps (Python extract, Python GDAL prepare, Node record generation) feed the existing import → tiles → validate pipeline. Internally `context.hazardPackages` stays a flat list, now one package per (hazard, scenario); the public manifest and assessment nest scenarios under each of the three hazards. The client picks one scenario per hazard through a shared `pickScenario` helper.

**Tech Stack:** Node 24 (`node --test`, Ajv), Python 3 stdlib `zipfile` + `osgeo` (GDAL 3.6.2 / GEOS 3.11, Debian Bookworm importer image), PostGIS, Tippecanoe/PMTiles, React + MapLibre, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-28-noah-hazard-scenarios-design.md`

**Scope:** Spec phases 1–4. Phase 5 (nationwide) needs its own short design first and is not planned here.

**Deviation from spec (implementation detail):** extraction is Python stdlib `zipfile` (`noah_extract.py`) rather than Node, because the project has no zip dependency and Python is already in the importer image; prepare runs Python directly from its npm script with no Node wrapper.

**Commits:** The user makes all commits. Each task's last step is "report changed files"; never run `git commit`.

## Global Constraints

- All NOAH records: `usage: "demo"`, `approval.status: "demo-verified"`, `approval.reviewer: "automated NOAH demo pipeline"`; exports `releaseEligible: false`. Public publication must still reject them.
- Geometry repair: `MakeValid(["METHOD=STRUCTURE", "KEEP_COLLAPSED=NO"])`, only on invalid features, keep polygonal part only; empty result → FID excluded and listed.
- Scenario ids: `flood-5yr`, `flood-25yr`, `flood-100yr`, `landslide`, `ssa1`, `ssa2`, `ssa3`, `ssa4`. Defaults: `{flood: "flood-100yr", landslide: "landslide", surge: "ssa4"}`.
- Layer families: `flood-Nyr` → `ph_fh_Nyr`; `ssaN` → `ph_ssh_ssaN`; landslide → `ph_lh`.
- Scenario meanings: `flood-Nyr` = "N-year rain return period"; `ssa1..4` = "Storm Surge Advisory N (peak height up to 2 m / up to 3 m / up to 4 m / more than 4 m)"; `landslide` = "Landslide susceptibility (merged NOAH landslide models)".
- Class mapping 1/2/3 → `Low`/`Medium`/`High`, paletteKey `"1"`/`"2"`/`"3"`, order 1/2/3. Flood field `Var`; surge field `HAZ`; landslide field read from the file (`LH` or `HAZ`; both present or neither → reject source).
- Publisher "DOST Project NOAH / UP NOAH"; license ODbL from the family metadata text. Dataset date, publisher version, resolution: `null` with a limitation line.
- Out of scope: DebrisFlow / AlluvialFan archives, compare-all view, combined risk score.
- Polygon absence or missing data is Unknown, never Low.
- Never persist precise coordinates; scenario choice lives in memory and inside the offline bundle only.
- Source archives live under `var/hazards/sources/noah/` (gitignored). No outreach to anyone; HDX download is anonymous.

## Review Focus

1. **Malicious or odd archive member names** (`../`, absolute paths, drive letters) in the untrusted zips must be refused, not written outside the extract root → test in Task 1.
2. **Province name case / spelling** (`batangas`, `Batangas`) must match the archive's `Batangas.zip` and an unknown province must appear as `missing`, not crash → test in Task 1.
3. **A shapefile whose `.prj` is absent or not EPSG:4326** must reject that source, not import with a guessed CRS → test in Task 2.
4. **Refresh delivering a release that lacks the resident's selected scenario** must fall back to the default, not crash or show stale data → test in Task 8.
5. **Offline bundle saved before this change (old flat assessment shape)** must be ignored as unusable rather than crash the panel → test in Task 10.

---

### Task 1: Archive housekeeping and `noah_extract.py`

**Files:**
- Create: `tools/hazards/noah_extract.py`
- Create: `tests/noah/test_extract.py`
- Modify: `package.json` (scripts)

**Interfaces:**
- Produces: CLI `python3 tools/hazards/noah_extract.py --downloads <dir> --out <dir> --provinces Batangas[,…]`; writes `<out>/inventory.json`:
  ```json
  {"schemaVersion":1,"generatedAt":"…","items":[
    {"hazard":"flood","scenario":"flood-25yr","province":"Batangas","status":"extracted",
     "outer":{"name":"Flood-…-002.zip","sha256":"…"},
     "inner":{"path":"Flood/25yr/Batangas.zip","sha256":"…"},
     "dir":"flood/flood-25yr/Batangas",
     "members":[{"path":"…/X.shp","bytes":1,"sha256":"…"}]}],
   "documents":[{"family":"flood","path":"flood/metadata_flood.txt","sha256":"…"}]}
  ```
  `status` ∈ `extracted | missing`. `members[].path` is relative to `<out>` with `/` separators.
- Inner-path → scenario table: `Flood/5yr|25yr|100yr/` → `flood-5yr|flood-25yr|flood-100yr`; `Landslide/LandslideHazards/` → `landslide`; `Storm Surge/StormSurgeAdvisory{1-4}/` → `ssa1..4`. Family documents: `Flood/metadata_flood.txt`, `Flood/01ReadMe_Flood.pdf`, `Landslide/metadata_landslide.txt`, `Landslide/01ReadMe_Landslide.pdf`, `Storm Surge/metadata_stormsurge.txt`, `Storm Surge/01ReadMe_StormSurge.pdf` → `<out>/<family>/<basename>`.

- [ ] **Step 1: Move the archives.** Create `var/hazards/sources/noah/` and move every `data/hazards/*.zip` into it (plain move; they are untracked). Ask the user whether `data/hazards/registry/README.md` (shown deleted) should be restored; if yes, `git checkout -- data/hazards/registry/README.md`.

- [ ] **Step 2: Write failing tests** in `tests/noah/test_extract.py` (`unittest`, fixtures built in a `tempfile.TemporaryDirectory` with `zipfile`: an outer zip containing `Flood/25yr/Batangas.zip` (inner zip with `B.shp/.shx/.dbf/.prj`), `Flood/metadata_flood.txt`, and `Storm Surge/StormSurgeAdvisory1/Batangas.zip`):
  - `test_extracts_requested_province_with_hashes`: item for `flood-25yr` has `status == "extracted"`, outer/inner sha256 equal `hashlib.sha256` of the fixture bytes, 4 members with correct sizes/hashes, files exist under `dir`.
  - `test_province_match_is_case_insensitive`: `--provinces batangas` yields the same items.
  - `test_unknown_province_and_absent_scenarios_are_missing`: `--provinces Nowhere` → every one of the 8 scenarios for `Nowhere` has `status == "missing"`; for Batangas, the 6 scenarios not in the fixture are `missing`.
  - `test_rerun_is_idempotent`: second run produces identical `items`.
  - `test_changed_existing_file_stops`: modify an extracted `.dbf`, rerun → exits non-zero, message contains `hash mismatch`, the modified file is unchanged.
  - `test_unsafe_member_names_rejected`: inner zip containing `../evil.shp` or `/abs.shp` → non-zero exit, nothing written outside `--out`.
  - `test_family_documents_copied`: `flood/metadata_flood.txt` listed in `documents` with correct sha256.

- [ ] **Step 3: Run to verify failure.** Run: `python -m unittest discover -s tests/noah -p "test_extract.py" -v` — Expected: FAIL (`ModuleNotFoundError: noah_extract`).

- [ ] **Step 4: Implement `main(argv: list[str]) -> int` and `extract(downloads: Path, out: Path, provinces: list[str]) -> dict` in `tools/hazards/noah_extract.py`.** Stream outer zips with `zipfile`; copy each needed inner zip to a temp file (inner zips are not seekable inside the outer stream) and hash it while copying; reject any member whose normalised path is absolute, contains `..`, or a drive letter; write via temp file + rename; hash files in 1 MiB chunks. Tests add `tools/hazards` to `sys.path` the same way `tests/geometry_acceptance/test_export.py` does.

- [ ] **Step 5: Run tests.** Same command — Expected: 7 passed.

- [ ] **Step 6: Add script** `"hazards:noah-extract": "docker compose -f deploy/compose.yaml --env-file .env --profile tools run --rm importer python3 tools/hazards/noah_extract.py"` and run it for Batangas: `npm run hazards:noah-extract -- --downloads var/hazards/sources/noah --out var/hazards/sources/noah/extracted --provinces Batangas`. Expected: inventory has 8 `extracted` Batangas items (3 flood, 1 landslide, 4 surge).

- [ ] **Step 7: Report changed files** to the user.

### Task 2: Importer GDAL bindings and `noah_prepare.py`

**Files:**
- Modify: `deploy/importer.Dockerfile:3` (add `python3-gdal`)
- Create: `tools/hazards/noah_prepare.py`
- Create: `tests/noah/test_prepare.py`
- Modify: `package.json` (scripts)

**Interfaces:**
- Consumes: Task 1 `inventory.json` items with `status == "extracted"`.
- Produces: per item, in `<out>/<hazard>/<scenario>/<Province>/`:
  - `features.geojsonl` — one Feature per original FID: `{"type":"Feature","id":<fid int>,"properties":{raw},"geometry":{Polygon|MultiPolygon},"adyaGeometryProvenance":{"schemaVersion":2,"sourceId":"<scenario>-<province-lower>","layer":"<layer>","featureId":<fid>,"method":"structure","prepareRunId":"<id>"}}`
  - `prepare-report.json` — `{"schemaVersion":1,"sourceId","status":"prepared|rejected","reason":null|"…","classField":"Var|HAZ|LH","layerMember":"…/X.shp","features":[{"featureId","originallyValid":bool,"repaired":bool,"droppedLowerDimensions":int,"excluded":bool}],"featureCount":<written>,"gdalVersion","geosVersion","exportSha256"}`
  - CLI: `python3 tools/hazards/noah_prepare.py --inventory <inventory.json> --out <dir>`; exit 0 even if some sources are rejected; non-zero only for I/O/inventory errors.
- `sourceId` format is reused by Task 4 as the record `componentId` suffix.

- [ ] **Step 1: Add `python3-gdal`** to the `apt-get install` line; rebuild: `docker compose -f deploy/compose.yaml --env-file .env --profile tools build importer`. Verify: `… run --rm importer python3 -c "from osgeo import gdal, ogr; print(gdal.__version__)"` prints `3.6.2`.

- [ ] **Step 2: Write failing tests** in `tests/noah/test_prepare.py` (build shapefiles with `ogr` in a temp dir, plus a minimal inventory):
  - `test_bowtie_is_repaired_and_valid`: flood source with one bowtie polygon `Var=3` → `features.geojsonl` has 1 Feature, geometry valid via `ogr.CreateGeometryFromJson(...).IsValid()`, report `repaired: true`, `properties == {"Var": 3}`, `id` equals original FID.
  - `test_valid_feature_untouched`: valid square → geometry equal to input coordinates, `repaired: false`.
  - `test_collapsed_feature_excluded`: zero-area polygon → `excluded: true`, `featureCount == 0` for that feature, other features still written.
  - `test_unknown_class_rejects_source`: `Var=4` → `status: "rejected"`, reason contains `class value`, no `features.geojsonl`.
  - `test_missing_or_wrong_crs_rejects_source`: no `.prj`, and a `.prj` for EPSG:32651 → both `rejected`, reason contains `EPSG:4326`.
  - `test_landslide_field_detection`: field `LH` only → `classField: "LH"`; both `LH` and `HAZ` → rejected with reason `ambiguous class field`.
  - `test_report_hash_matches_output`: `exportSha256` equals sha256 of `features.geojsonl`.

- [ ] **Step 3: Run to verify failure** (inside importer, which has `osgeo`): `docker compose … run --rm importer python3 -m unittest discover -s tests/noah -p "test_prepare.py" -v` — Expected: FAIL (`ModuleNotFoundError: noah_prepare`).

- [ ] **Step 4: Implement `prepare_source(item: dict, extract_root: Path, out: Path, run_id: str) -> dict` and `main(argv) -> int`.** CRS check via the layer's spatial reference `AutoIdentifyEPSG()`/`GetAuthorityCode(None) == "4326"`; class field: flood `Var`, surge `HAZ`, landslide whichever of `LH`/`HAZ` exists; values must be in {1,2,3}. For invalid geometry use `MakeValid(["METHOD=STRUCTURE","KEEP_COLLAPSED=NO"])`, then keep only Polygon/MultiPolygon parts (count the others as `droppedLowerDimensions`). Write raw properties with OGR's native types (ints stay ints). Stream one feature at a time.

- [ ] **Step 5: Run tests.** Expected: 7 passed.

- [ ] **Step 6: Add script** `"hazards:noah-prepare": "docker compose -f deploy/compose.yaml --env-file .env --profile tools run --rm importer python3 tools/hazards/noah_prepare.py"`; run for Batangas with `--inventory var/hazards/sources/noah/extracted/inventory.json --out var/hazards/sources/noah/prepared`. Expected: 8 reports; note any `rejected` in the task report to the user.

- [ ] **Step 7: Report changed files.**

### Task 3: `geometryProcessing` v2 contract and verification

**Files:**
- Modify: `shared/hazard-contract.schema.json:9` (`geometryProcessing` → `oneOf` v1 | v2)
- Modify: `shared/hazard-contract.mjs` (`validateSourceRecord`)
- Create: `tools/hazards/automated-export.mjs`
- Modify: `tools/hazards/source-review.mjs:19-20`, `tools/hazards/vector-reader.mjs:20`
- Modify: `server/hazards/registry.mjs` (layer family per scenario)
- Modify: `tests/helpers/hazard-fixtures.mjs`
- Test: `tests/hazards/contracts.test.mjs`, `tests/hazards/registry.test.mjs`, create `tests/hazards/automated-export.test.mjs`

**Interfaces:**
- v2 shape: `{schemaVersion: 2, automated: true, method: "structure", sourceId, layerMember, inventory: {file, sha256}, prepareReport: {file, sha256}, archiveSha256, members: [archiveMember] (minItems 4), exportSha256}`.
- Produces: `verifyAutomatedSource(record, evidenceRoot) -> Promise<{sourceId, exportSha256, featureCount, supportingFiles: [{file, sha256}]}>` (same fields `vector-reader.mjs` reads from v1's `verifyDerivedSource`).
- Produces: `layerFamilyFor(hazardId: string, scenarioId: string) -> string` exported from `server/hazards/registry.mjs`, per Global Constraints.

- [ ] **Step 1: Write failing tests.**
  - contracts: `v2 provenance accepted for demo record`; `v2 provenance rejected when usage is not demo` (ContractError message `Automated geometry provenance requires demo usage`); `v2 unsafe path rejected` (`../x.json` in `prepareReport.file`); v1 fixtures still pass.
  - automated-export: build a temp evidence root with an inventory, a prepare report and a 2-feature `features.geojsonl`; `verifyAutomatedSource` returns `featureCount: 2`; changing one byte of the geojsonl → rejects `checksum`; report `status: "rejected"` → rejects `Rejected source`; record `archiveSha256` not equal to the inventory item's `inner.sha256` → rejects `Original source identity`; feature with wrong `adyaGeometryProvenance.method` → rejects.
  - registry: `layerFamilyFor("flood","flood-25yr") === "ph_fh_25yr"`, `("surge","ssa2") === "ph_ssh_ssa2"`, `("landslide","landslide") === "ph_lh"`; a flood record with `scenario.id: "flood-5yr"` and `layerFamily: "ph_fh_100yr"` is blocked with `layer family must match scenario`; the existing 100-yr / SSA4 fixtures still approve.

- [ ] **Step 2: Run to verify failure.** Run: `node --test tests/hazards/contracts.test.mjs tests/hazards/registry.test.mjs tests/hazards/automated-export.test.mjs` — Expected: FAIL.

- [ ] **Step 3: Implement.** Schema `oneOf` with `schemaVersion` const 1 / 2. In `validateSourceRecord`, run the existing path-safety and member-completeness checks over v2's `inventory.file`, `prepareReport.file` and members, and require `usage === "demo"` for v2. `verifyAutomatedSource` verifies every file hash under `evidenceRoot`, finds the inventory item whose `inner.sha256 === archiveSha256` and whose members deep-equal `members`, checks report `status === "prepared"` and `exportSha256`, then streams the geojsonl checking `id`, key set `['adyaGeometryProvenance','geometry','id','properties','type']`, provenance `{schemaVersion:2, sourceId, method:"structure"}` and count `=== report.featureCount`. `source-review.mjs` and `vector-reader.mjs` dispatch on `geometryProcessing.schemaVersion` (1 → `verifyDerivedSource`, 2 → `verifyAutomatedSource`). Registry replaces the two hard-coded flood/surge family checks with `record.layerFamily !== layerFamilyFor(record.hazardId, record.scenario.id)`; landslide keeps today's "family required" check only (existing synthetic landslide family stays valid).

- [ ] **Step 4: Run tests.** Same command plus `npm test` — Expected: all pass.

- [ ] **Step 5: Report changed files.**

### Task 4: `noah-records.mjs` and the HDX boundary

**Files:**
- Create: `tools/hazards/noah-records.mjs`
- Create: `tools/hazards/boundary_filter.py`
- Create: `tests/hazards/noah-records.test.mjs`
- Modify: `package.json` (scripts)

**Interfaces:**
- Consumes: Task 1 inventory, Task 2 reports, Task 3 v2 shape and `layerFamilyFor`.
- Produces: CLI `node tools/hazards/noah-records.mjs --root var/hazards/sources/noah --out var/hazards/sources/noah/records --boundary <boundary.geojson> --boundary-archive <hdx archive>`; writes `evidence.json` at `--root` (`[{id, path, sha256}]`, paths relative to `--root`), one `<componentId>.json` per prepared source, `boundary.json`, and `records.json` (array of record paths for `hazards:import --records`).
- `buildHazardRecord({item, report, documents, evidenceIds, acquiredAt}) -> record` (pure, exported for tests). `componentId` = `noah-<sourceId>`; `datasetId` = `noah-<hazard>-<scenario>`; `datasetVersion` = `exportSha256`; `sourceFile` = path of `features.geojsonl` relative to `--root`; `sha256` = `exportSha256`; `crs: "EPSG:4326"`; `coverage: null`; `limitations` include: "Geometry repaired automatically (GDAL MakeValid STRUCTURE); not independently reviewed.", "Evaluated coverage is unknown; areas without a mapped polygon are Unknown, not safe.", "Publisher date, version and resolution are not documented in the download."
- Boundary: `python3 tools/hazards/boundary_filter.py --archive <hdx zip> --pcode PH04010 --out <boundary.geojson>` exports the admin-level-2 feature whose pcode field equals the code.

- [ ] **Step 1: Download the boundary.** From the HDX dataset `cod-ab-phl` (Philippines subnational administrative boundaries) download the admin boundary archive anonymously to `var/hazards/sources/hdx/`; record the exact URL and download time in the task report and in the boundary record's `source`.

- [ ] **Step 2: Write failing tests** in `tests/hazards/noah-records.test.mjs`:
  - `flood 25yr record`: `buildHazardRecord` output passes `validateSourceRecord`, `scenario.id === "flood-25yr"`, `scenario.meaning === "25-year rain return period"`, `layerFamily === "ph_fh_25yr"`, `classMapping` maps `{Var: 1}` → `Low` paletteKey `"1"`, `approval.reviewer === "automated NOAH demo pipeline"`, `usage === "demo"`, `datasetDate === null`.
  - `landslide uses detected field`: report `classField: "LH"` → mapping values use `LH`.
  - `surge ssa4 meaning`: `"Storm Surge Advisory 4 (peak height more than 4 m)"`.
  - `rejected reports produce no record`.
  - `reviewSource approves generated record` when evidence ids for metadata/readme/inventory/report are present and verified.

- [ ] **Step 3: Run to verify failure.** `node --test tests/hazards/noah-records.test.mjs` — Expected: FAIL.

- [ ] **Step 4: Implement** `buildHazardRecord`, `buildBoundaryRecord`, and the CLI; implement `boundary_filter.py` with `ogr` (match the pcode field case-insensitively among `ADM2_PCODE`/`adm2_pcode`; exactly one match or exit non-zero).

- [ ] **Step 5: Run tests.** Expected: pass; `npm test` green.

- [ ] **Step 6: Add scripts** `hazards:noah-records` (Node, in importer) and `hazards:boundary-filter`; run both for Batangas. Then `npm run hazards:review -- --record <each>.json --evidence-root var/hazards/sources/noah` — Expected: no blockers for all 8 hazard records and the boundary.

- [ ] **Step 7: Report changed files.**

### Task 5: Nested manifest and assessment contract

**Files:**
- Modify: `shared/hazard-contract.schema.json` (`manifest.hazards`, `assessment.hazards`, `schemaVersion`)
- Modify: `shared/hazard-contract.mjs`
- Modify: `tests/helpers/hazard-fixtures.mjs`, `tests/helpers/map-fixtures.mjs`, `tests/helpers/validation-fixtures.mjs`
- Test: `tests/hazards/contracts.test.mjs`

**Interfaces:**
- Manifest hazard entry: `{hazardId, defaultScenario, scenarios: [package]}`; assessment hazard entry: `{hazardId, defaultScenario, results: [result]}`. Manifest `schemaVersion` bumped by 1 (add the field if absent, const `2`).
- Produces in `shared/hazard-contract.mjs`:
  - `packageKey(p: {hazardId, scenario: {id}}) -> string` → `"flood:flood-25yr"`
  - `nestByHazard(items: Array<{hazardId, scenario}>, defaults: Record<string,string>, field: "scenarios"|"results") -> Array<entry>` ordered flood, landslide, surge; items keep input order within a hazard
  - `flatScenarios(hazards: Array<entry>) -> Array<package|result>`

- [ ] **Step 1: Write failing tests:** nested manifest fixture validates; duplicate `scenario.id` within a hazard → `Duplicate scenario`; `defaultScenario` not among scenarios → `Default scenario missing`; hazard with zero scenarios → schema error; nested assessment validates and every result's `assessedAt` check still applies; `nestByHazard` with flat input of 3 flood + 1 landslide + 4 surge returns three entries in order with defaults; `flatScenarios(nestByHazard(x)) ` deep-equals `x` reordered by hazard.
- [ ] **Step 2: Run to verify failure.** `node --test tests/hazards/contracts.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement.** `validateManifest`/`validateAssessment` call `threeHazards` on the entries, then run today's per-package / per-result checks over `flatScenarios(...)`. Update fixtures to the nested shape (fixture packages keep `flood-100yr`, `landslide`, `ssa4` scenarios; add a second flood scenario `flood-25yr` to the manifest fixture).
- [ ] **Step 4: Run tests.** `npm test` — this task intentionally leaves consumers in Tasks 6–10 failing; list which test files fail in the report. Contract tests must pass.
- [ ] **Step 5: Report changed files.**

### Task 6: Importer grouping, products, validation, releases

**Files:**
- Modify: `tools/hazards/import-release.mjs:20,34,45-49,91+`
- Modify: `tools/hazards/build-products.mjs`, `tools/hazards/map-policy.mjs:13`, `tools/hazards/validate-release.mjs:40,53,55,68`, `tools/hazards/publish-release.mjs:11`
- Modify: `server/hazards/releases.mjs:66-74,93`, `server/hazards/demo-store.mjs:15-16`
- Test: `tests/hazards/import.test.mjs`, `tests/hazards/validation.test.mjs`, `tests/hazards/publication.test.mjs`, `tests/hazards/demo-store.test.mjs`, `tests/integration/import.test.mjs`

**Interfaces:**
- Consumes: `packageKey`, `nestByHazard`, `flatScenarios` (Task 5).
- Importer options add `defaultScenarios: Record<hazardId, scenarioId>`; CLI `--defaults flood=flood-100yr,landslide=landslide,surge=ssa4`. Stored as `context.defaultScenarios`. `context.hazardPackages` = flat list, one package per (hazardId, scenario.id); `datasetId = \`${hazardId}-${scenario.id}-${releaseId}\``.
- Validation expectations gain `scenarioId`; lookup by `packageKey`.

- [ ] **Step 1: Write failing tests:** importing records for 2 flood scenarios + landslide + 2 surge produces 5 packages with unique `datasetId`s; missing default (`--defaults surge=ssa9`) → `Default scenario missing`; two records with the same hazard and scenario id but different `meaning` → `Package scenario reconciliation required`; `validate-release` builds a manifest whose `hazards` is nested with the defaults; `releases.mjs` rejects a manifest whose scenario package does not match the accepted context by `packageKey`; publication still rejects demo context.
- [ ] **Step 2: Run to verify failure.** `node --test tests/hazards/import.test.mjs tests/hazards/validation.test.mjs tests/hazards/publication.test.mjs tests/hazards/demo-store.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement.** Group records by `packageKey`; check every hazard has ≥1 package; manifest `hazards: nestByHazard(productReport.hazardPackages, context.defaultScenarios, "scenarios")`; every consumer that did `manifest.hazards.flatMap(h => h.products)` uses `flatScenarios(manifest.hazards).flatMap(...)`; every `find(h => h.hazardId === x.hazardId)` becomes a `packageKey` comparison.
- [ ] **Step 4: Run tests.** Unit command above, then `npm run test:import` — Expected: pass.
- [ ] **Step 5: Report changed files.**

### Task 7: Per-scenario assessment

**Files:**
- Modify: `server/hazards/assess.mjs` (`assessReleasePoint`)
- Modify: `src/resident/assessmentSession.js:65-80`
- Test: `tests/hazards/assessment-policy.test.mjs`, `tests/hazards/demo-policy.test.mjs`, `tests/hazards/client-session.test.mjs`, `tests/assessment.test.mjs`

**Interfaces:**
- `assessReleasePoint(point, context, deps)` returns `{…, hazards: nestByHazard(results, context.defaultScenarios, "results")}`; each result is `combineHazard(...)` for one package, unchanged.
- Session check matches each result to its package by `packageKey`.

- [ ] **Step 1: Write failing tests:** a point inside the flood-100yr polygon but outside flood-5yr returns flood results `[flood-5yr: unavailable absence_semantics_unverified, flood-100yr: available High]`; a store that throws for one component yields `state: "error", reason: "query_failed"` for that scenario only while the others are available; outside the boundary every scenario is `outside_pilot`; client session rejects an assessment whose scenario result has a mismatched `datasetVersion`.
- [ ] **Step 2: Run to verify failure.** `node --test tests/hazards/assessment-policy.test.mjs tests/hazards/demo-policy.test.mjs tests/hazards/client-session.test.mjs tests/assessment.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement.** Keep the per-package `Promise.all`; wrap each package's store calls so a thrown error becomes that package's `query_failed` result; nest at the end.
- [ ] **Step 4: Run tests.** Same command + `npm test` — Expected: pass except UI files handled in Tasks 8–10.
- [ ] **Step 5: Report changed files.**

### Task 8: `pickScenario`, summary line, presentation and Scout

**Files:**
- Create: `src/resident/scenarios.js`
- Modify: `src/resident/presentation.js:39-48,160`, `src/resident/scout.js:33-50`, `src/resident/offlineScout.js`
- Modify: `src/resident/assessmentSession.js` (scenario selection state)
- Test: create `tests/hazards/scenarios.test.mjs`; modify `tests/hazards/presentation.test.mjs`, `tests/hazards/scout.test.mjs`, `tests/hazards/client-session.test.mjs`

**Interfaces:**
- `pickScenario(entry: {defaultScenario, scenarios?|results?}, scenarioId?: string) -> package|result` — returns the item with `scenario.id === scenarioId`, else the default.
- `scenarioSummary(entry: {results}, language: "en"|"fil") -> string|null` — `null` when every result has the same displayed level; else `"Low at 5-yr · Medium at 25-yr · High at 100-yr"`; unavailable results render `"Unknown"`. Short labels: `flood-Nyr` → `N-yr`, `ssaN` → `SSAN`.
- Session gains `scenarios: {flood, landslide, surge}` and `selectScenario(hazardId, scenarioId)`; initialised from the release's `defaultScenario`s; reset to defaults on a new location; on refresh keep the value only if the new release has it.

- [ ] **Step 1: Write failing tests:** `pickScenario` returns default for `undefined` and for an id not present; `scenarioSummary` cases: all `High` → `null`; Low/Medium/High → exact string above; one unavailable → contains `Unknown at 5-yr`; surge labels `SSA1`…; Scout answer for flood includes the selected scenario id and, when levels differ, the summary string; session: `selectScenario("flood","flood-25yr")` then new location → back to `flood-100yr`; refresh to a release without `flood-25yr` → `flood-100yr`.
- [ ] **Step 2: Run to verify failure.** `node --test tests/hazards/scenarios.test.mjs tests/hazards/presentation.test.mjs tests/hazards/scout.test.mjs tests/hazards/client-session.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement.** `presentHazard(result, language, pkg)` keeps its signature; callers pass `pickScenario(...)` results. Scout `answer` reads the session's selected scenario.
- [ ] **Step 4: Run tests.** Same command — Expected: pass.
- [ ] **Step 5: Report changed files.**

### Task 9: Assessment panel picker

**Files:**
- Modify: `src/resident/AssessmentPanel.jsx:230-240,318-340`
- Modify: `src/resident/resident.css` (picker styles, reuse existing chip tokens)
- Test: `tests/resident.spec.mjs` (Playwright, existing demo fixtures)

**Interfaces:**
- Consumes: `pickScenario`, `scenarioSummary`, `session.scenarios`, `selectScenario` (Task 8).

- [ ] **Step 1: Write failing Playwright tests:** flood row shows a radio group named `Flood scenario` with options `5-yr`, `25-yr`, `100-yr`, `100-yr` checked; choosing `25-yr` changes the row level text to the fixture's 25-yr level; summary line appears when fixture levels differ; landslide row has no radio group; arrow keys move between options and Space selects; checking another location resets to `100-yr`.
- [ ] **Step 2: Run to verify failure.** `npx playwright test tests/resident.spec.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement** a `<fieldset><legend>Flood scenario</legend>` of native `input type="radio"` styled as chips, rendered only when the hazard has >1 scenario; the summary `<p>` under it when `scenarioSummary` is non-null.
- [ ] **Step 4: Run tests.** Same command — Expected: pass; `npx playwright test tests/resident-layout.spec.mjs` still passes at mobile width.
- [ ] **Step 5: Report changed files.**

### Task 10: Map visibility, legend and offline

**Files:**
- Modify: `src/resident/mapProducts.js:21-24,88-130,168,192` (`setVisible`)
- Modify: `src/resident/ResidentMap.jsx:315-334,541`
- Modify: `src/offline/sync.js:198`, `src/resident/useHazardAssessment.js` (saved-bundle shape check)
- Test: `tests/hazards/map-products.test.mjs`, `tests/map-legend.spec.mjs`, `tests/offline.spec.mjs`

**Interfaces:**
- Layer records gain `scenarioId`; layer id `adya-${releaseId}-${hazardId}-${scenarioId}-${componentId}`.
- `setVisible(hazardId: string|null, scenarioId: string)` shows only layers with both matching.
- Legend and scenario meaning come from `pickScenario(entry, session.scenarios[hazardId])`.

- [ ] **Step 1: Write failing tests:** unit — products for 3 flood scenarios create 3 layer groups, `setVisible("flood","flood-25yr")` leaves only the 25-yr layers `visible`; Playwright — switching to `25-yr` swaps the visible layer and legend text shows `25-year rain return period`; offline — after sync, going offline keeps the picker working and the 25-yr level matches online; a saved bundle whose `assessment.hazards[0]` lacks `results` (old flat shape) is treated as no saved copy (offline empty state, no crash).
- [ ] **Step 2: Run to verify failure.** `node --test tests/hazards/map-products.test.mjs` and `npx playwright test tests/map-legend.spec.mjs tests/offline.spec.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement.** Iterate `flatScenarios(manifest.hazards)` when adding products; the legend lookup uses the package being added; `ResidentMap` passes `session.scenarios[active]` to `setVisible`; offline sync collects products via `flatScenarios`; `saved()` rejects bundles failing `validateAssessment`.
- [ ] **Step 4: Run tests.** Same commands, then full `npm test`, `npm run lint`, `npx playwright test` — Expected: all pass.
- [ ] **Step 5: Report changed files.**

### Task 11: Batangas end-to-end demo run and docs

**Files:**
- Modify: `docs/hazards/operations.md` (new "NOAH automated demo pipeline" section: the five commands and paths)
- Modify: `docs/hazards/pilot-acceptance.md` (status row for the NOAH demo run)
- Modify: `PRODUCT.md` ("Product Purpose": scenarios selectable)

- [ ] **Step 1: Run the pipeline** in order: `hazards:noah-extract` → `hazards:noah-prepare` → `hazards:noah-records` (+ boundary) → `hazards:import -- --release noah-batangas-<date> --records var/hazards/sources/noah/records/records.json --source-root var/hazards/sources/noah --output-root var/hazards/imports --defaults flood=flood-100yr,landslide=landslide,surge=ssa4` → `hazards:tiles` → `validate-demo`. Expected: release accepted with 8 packages; record each command's exit status.
- [ ] **Step 2: Observe in the browser** via `npm run hazards:demo`: pick a coastal Batangas point (e.g. near Batangas City port) and an inland upland point; switch every flood and surge scenario; capture desktop and 390 px mobile screenshots into `var/hazards/evidence/` labelled "automated demo check".
- [ ] **Step 3: Update docs** listed above; state geometry repair is automated and unreviewed, coverage unknown, debris-flow/alluvial excluded.
- [ ] **Step 4: Report** changed files, pipeline outputs (rejected sources, excluded FIDs per source) and screenshot paths to the user.

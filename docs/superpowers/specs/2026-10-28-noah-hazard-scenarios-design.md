# NOAH hazard data and scenarios design

Date: 2026-10-28. Status: approved in conversation; awaiting written-spec review.

## Amendment (2026-10-28, user decision)

- Scenario pickers and the cross-scenario summary are removed. The demo imports only flood 5-year, landslide and storm surge SSA1; the other scenarios are not imported. These are the mildest scenarios; the user chose them knowing that the 25/100-year flood and SSA2–4 maps show larger hazard areas. The nested per-scenario contract is kept (one scenario per hazard) so later phases can add scenarios back.
- Coverage is verified from NOAH's metadata coverage statements (flood: entire Philippines; landslide: entire provinces; storm surge: entire coastal provinces): each NOAH record uses the Batangas boundary as its coverage area, cited to the family metadata document.
- Inside coverage, a point in no hazard polygon returns the documented class "Very low" (`rules.noIntersectionClass`, user decision), shown as "Very low hazard level" without colour and with the note "NOAH mapped this area for this scenario and found no hazard zone at this point, so the risk is very low. This is not a guarantee of safety."
- Where NOAH polygons of different levels overlap, the more severe level is shown (`rules.overlapResolution` High > Medium > Low, user decision); the map masks the lower level there. Outside Batangas stays outside pilot coverage.
- Supersedes the selectable-scenario, worst-case-default and Unknown-for-absence parts below.

## Intent

Use the official DOST Project NOAH downloads (flood, landslide, storm surge; ODbL) for the resident hazard assessment. Deliver Batangas first, with every scenario selectable, and design so later phases expand nationwide province by province.

Success: a resident in Batangas sees flood, landslide and storm-surge levels from the official files; can switch flood between 5/25/100-year and storm surge between SSA1–4 (worst case by default); missing data still reads Unknown, never low.

## Decisions

| Topic | Decision |
| --- | --- |
| Scope | Batangas first, nationwide later (phase 5). |
| Release type | Private local demo under the [demo amendment](2026-10-05-adya-private-demo-amendment.md). All records `usage: "demo"`, exports `releaseEligible: false`. Public publication still rejects demo records. |
| Invalid geometry | Automated GDAL `MakeValid(METHOD=STRUCTURE, KEEP_COLLAPSED=NO)` for every source, applied only to invalid features. No per-source human review. The strict two-method research/review path (geometryProcessing v1) stays available for any future public release. |
| Scenario model | One package per (hazard, scenario), nested under each hazard (approach A). |
| Scenario UX | Per-hazard picker with worst-case default; map follows the picker. |
| Landslide extras | Nationwide DebrisFlow and AlluvialFan archives are out of scope. Only per-province `LandslideHazards` are used. |
| Boundary | Re-download the public HDX Philippines admin boundaries (anonymous, no outreach). Admin level 2 `PH04010` for Batangas; full level-2 set in phase 5. |

## Source data

Downloads (about 23 GB) currently sit in `data/hazards/*.zip` and are not gitignored. Phase 1 moves them to `var/hazards/sources/noah/` (already ignored).

Structure: outer zips contain per-province inner zips of ESRI shapefiles, WGS 84 (EPSG:4326).

| Hazard | Inner path | Scenarios | Class field (per metadata) |
| --- | --- | --- | --- |
| Flood | `Flood/{5yr,25yr,100yr}/<Province>.zip` | `flood-5yr`, `flood-25yr`, `flood-100yr` | `Var` 1/2/3 |
| Landslide | `Landslide/LandslideHazards/<Province>.zip` | `landslide` | metadata says `HAZ`; earlier research found `LH` in the actual files. Preparation reads the actual field. |
| Storm surge | `Storm Surge/StormSurgeAdvisory{1-4}/<Province>.zip` | `ssa1`…`ssa4` | `HAZ` 1/2/3 |

Family metadata: `Flood/metadata_flood.txt`, `Landslide/metadata_landslide.txt`, `Storm Surge/metadata_stormsurge.txt`, and each family's `01ReadMe_*.pdf`.

Scenario meanings (from the metadata text): `flood-Nyr` = "N-year rain return period"; `ssa1`–`ssa4` = "Storm Surge Advisory N (peak height up to 2 m / 3 m / 4 m / more than 4 m)"; `landslide` = "Landslide susceptibility (merged NOAH landslide models)". Each `evidenceRef` points at the retained metadata file.

## 1. Contract

Manifest and assessment keep exactly three hazard entries in the order flood, landslide, surge (`threeHazards` keeps working). Each entry nests its scenarios:

```js
manifest.hazards = [
  { hazardId: "flood", defaultScenario: "flood-100yr",
    scenarios: [<package flood-5yr>, <package flood-25yr>, <package flood-100yr>] },
  { hazardId: "landslide", defaultScenario: "landslide", scenarios: [<package landslide>] },
  { hazardId: "surge", defaultScenario: "ssa4",
    scenarios: [<package ssa1>, <package ssa2>, <package ssa3>, <package ssa4>] },
];

assessment.hazards[i] = { hazardId, defaultScenario, results: [<result per scenario>] };
```

- `package` and `result` keep their current shapes. `scenario.id` is the key and must be unique within a hazard.
- `defaultScenario` must name one of that hazard's scenarios; validation fails otherwise.
- Defaults are supplied as an import option (`{flood: "flood-100yr", surge: "ssa4"}`; a single-scenario hazard defaults to its only scenario). Nothing is inferred.
- Source records are unchanged; they already carry `scenario`. The importer groups records by `hazardId`, then `scenario.id`, replacing `records[0].scenario`.
- Manifest `schemaVersion` is bumped. No reader for the old shape (no old releases exist on this machine). Fixtures, `createDemoStore` and `makeDemoCells` move to the new shape.

`geometryProcessing` gains a v2 variant:

```js
{ schemaVersion: 2, automated: true, method: "structure",
  inventory: <evidenceFile>, prepareReport: <evidenceFile>,
  archiveSha256, members: [<archiveMember>], exportSha256 }
```

The importer accepts v2 only when the record's `usage` is `"demo"`. v1 is unchanged.

## 2. Pipeline

Three new steps precede the existing `hazards:import` → `hazards:tiles` → `hazards:validate`. All run in the importer container so GDAL/GEOS versions are fixed (Debian Bookworm: GDAL 3.6.2, GEOS 3.11; supports `METHOD=STRUCTURE`). Add `python3-gdal` to `deploy/importer.Dockerfile`.

### 2.1 `hazards:noah-extract` (`tools/hazards/noah-extract.mjs`)

- Input: `var/hazards/sources/noah/*.zip`, `--provinces <names|all>`.
- Streams outer zips; extracts only the matching inner zips and their shapefile members into `var/hazards/sources/noah/extracted/<hazard>/<scenario>/<Province>/`. Always copies the family metadata text and readme PDFs.
- Writes `inventory.json`: for every extracted item, outer zip name and sha256, inner zip path and sha256, every member's path, size and sha256 (`.shp`, `.dbf`, `.shx`, `.prj`, `.cpg` together).
- A requested province/scenario not present in any download is listed as `missing`.
- Idempotent. If an existing extracted file's hash differs, it stops and overwrites nothing.

### 2.2 `hazards:noah-prepare` (`tools/hazards/noah_prepare.py` + Node wrapper)

Per extracted shapefile:

1. Require EPSG:4326 and the family's class field (actual field is read for landslide; ambiguous or missing → reject the source).
2. Require every class value in {1, 2, 3}; otherwise reject the source.
3. For invalid features only, `MakeValid(["METHOD=STRUCTURE", "KEEP_COLLAPSED=NO"])`, keep the polygonal part. A feature that becomes empty is excluded and listed.
4. Write `.geojsonl` in the existing derived format: one Feature per original FID, `id` = FID, raw properties unchanged, `adyaGeometryProvenance` foreign member (method, source/layer/FID, prepare-run id).
5. Write `prepare-report.json`: per-FID original validity, repaired FIDs, dropped lower-dimension components, excluded FIDs, GDAL/GEOS versions, output sha256.

A rejected source is recorded in its report; other sources continue.

### 2.3 `hazards:noah-records` (`tools/hazards/noah-records.mjs`)

Generates one source record per (hazard, scenario, province) and one `evidence.json` index from retained files. No human judgement is represented.

- Publisher DOST Project NOAH / UP NOAH; `reuseTerms` ODbL from the metadata text; `classMapping` 1/2/3 → Low/Medium/High from the metadata text; `scenario` per the table above; `crs`; `usage: "demo"`; `approval: {status: "demo-verified", reviewer: "automated NOAH demo pipeline", reviewedAt}`.
- Dataset date, publisher version and resolution stay `null` with limitations. Coverage is unverified.
- Boundary: a fetch step downloads the HDX Philippines admin boundary archive (original bytes and hash retained); a filter step exports admin level 2 `PH04010` to `.geojson`; a boundary record is generated the same way.

Nationwide: `--provinces all` or per-region lists run the same steps; outputs are keyed by province so batches are independent.

## 3. Assessment and resident UI

Shared helper `src/resident/scenarios.js`:

```js
export function pickScenario(hazardEntry, scenarioId) // → selected result or package; falls back to defaultScenario
```

- **Server** (`server/hazards/assess.mjs`): loops each hazard's scenarios and returns all results (8 indexed point lookups for Batangas).
- **Session**: `session.scenarios = {flood, surge}` initialised from `defaultScenario`. Reset with Scout when the resident checks another location. Not written to browser storage except inside the offline bundle's saved result. On refresh, keep the selection if it still exists, else fall back to the default.
- **Assessment panel** (`AssessmentPanel.jsx`): each row shows `presentHazard(pickScenario(...))`. Flood and surge rows get a labelled native radio group styled as the existing chips (5-yr / 25-yr / 100-yr; SSA1–SSA4). Landslide has no control. When levels differ across scenarios, a summary line appears ("Low at 5-yr · Medium at 25-yr · High at 100-yr"); Unknown is shown, never omitted.
- **Map** (`mapProducts.js`, `ResidentMap.jsx`): add layers for every scenario's products; only the selected scenario is visible; switching toggles visibility. Legend and scenario meaning come from the selected package. The demo crosshatch check scans all scenarios.
- **Scout** (`scout.js`, `offlineScout.js`): answers for the selected scenario (already cites `scenario.id` and meaning); appends the same summary line when levels differ. Existing safety wording is unchanged.
- **Offline** (`offline/sync.js`): caches tiles for all scenarios' products within the existing 5 km area; the saved hazard result contains every scenario result at the rounded point so the picker works offline.

Out of scope: compare-all map view, side-by-side layers, any combined risk score.

## 4. Error handling

| Failure | Behaviour |
| --- | --- |
| Province/scenario zip missing | `missing` in inventory; no package for that scenario. A hazard with zero scenarios fails the import. |
| Member hash changed on rerun | Extraction stops; nothing overwritten. |
| Wrong CRS, missing/ambiguous class field, value outside 1/2/3 | That source is rejected and reported; others continue. |
| Feature empty after MakeValid | FID excluded and listed; points there return the existing Unknown reason. |
| `defaultScenario` not in release | Manifest validation fails; import fails. |
| Selected scenario missing after refresh | Fall back to default; panel shows the active scenario. |
| One scenario's query fails | That result is `state: "error"`, `reason: "query_failed"`; other scenarios still show. |

## 5. Testing

- Unit (`tests/hazards/*.test.mjs`): nested contract (unique ids, valid default), v2 `geometryProcessing` accepted only with `usage: "demo"` and rejected by publication, `pickScenario`, summary-line builder, record generation from a fixture metadata text.
- Extraction: a tiny nested-zip fixture built at test time; inventory hashes, idempotent rerun, stop on hash mismatch, `missing` entries.
- Python (`tests/noah_prepare/`): bowtie polygon repaired; collapsed polygon excluded; unknown class value rejects the source.
- Integration (`test:import`): synthetic two-flood/two-surge release through import → tiles → assessment returns per-scenario results.
- Playwright: picker switches row level, map layer and legend; resets on another location; works offline; keyboard accessible.
- Real data: recorded manual Batangas run end to end in the local demo with desktop and mobile screenshots, labelled automated demo checks.

## 6. Phases

Each phase ends with passing tests and a short report. The user commits.

1. **Housekeeping and extraction**: move zips to `var/hazards/sources/noah/`; restore or confirm `data/hazards/registry/README.md` (currently shown deleted); `noah-extract` with tests; Batangas inventory.
2. **Preparation and records**: `python3-gdal` in the importer image; `noah_prepare.py`, `noah-records`, HDX boundary fetch/filter; v2 `geometryProcessing`; Batangas `.geojsonl`, records and `evidence.json`.
3. **Scenario-keyed contract and server**: nested manifest/assessment, importer grouping, `assess.mjs`, fixtures and demo store; Batangas import → tiles → validate in the local demo.
4. **Resident UI**: `pickScenario`, panel picker and summary, map visibility and legend, Scout, offline, Playwright; real Batangas screenshots.
5. **Nationwide expansion** (own short design first): `--provinces all` batches, admin level 2 boundary set, `outside_pilot` meaning "outside imported provinces", tile/zoom limits, import time and disk budget.

## Limitations carried into results

- Geometry repair is automated and unreviewed; repaired features may differ from the publisher's intent.
- Evaluated coverage is unknown; polygon absence is Unknown, never safe.
- Publisher dates, versions and resolution are unknown.
- Landslide debris-flow/alluvial-fan supplements are not included.

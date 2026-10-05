# Private Batangas demo verification

2026-10-05, Asia/Taipei. The [private-demo amendment](../superpowers/specs/2026-10-05-adya-private-demo-amendment.md) governs this work. Independent GIS sign-off is not a completion requirement. Automated geometry, import and map checks, attribution and permitted local derivative use remain required. Unverified coverage and unresolved conflicting classifications remain unknown or ambiguous.

The completed actual-source demo is `batangas-private-demo-20261005-v2`, available locally at <http://127.0.0.1:4180>. It uses a dedicated local database schema and private artifact root. No public release was published and no public current-release pointer changed.

## Retained actual evidence

| Check | Private evidence |
| --- | --- |
| Original retained packet, both methods and 112 artifacts | `var/hazards/research/2026-10-04/geometry-comparison/runs/run-zLnW9j` |
| Dimensions, contributing FIDs and offline report | `var/hazards/phase2/review-preparation/run-49EQhF` |
| Explicit automated demo decisions | `var/hazards/phase2/demo-review/automated-acceptance.json` |
| Exact exports and complete streamed piece lineage | `var/hazards/phase2/demo-exports/run-PJEE28/exports` |
| Attribution, file-specific license/readmes and publisher mappings | `var/hazards/evidence.json`, `var/hazards/phase2/demo-records` |
| Actual corrected import | `var/hazards/phase2/demo-import-result-v2.json` |
| Original precision discrepancy and retained earlier candidate | `var/hazards/phase2/demo-runtime-before-boundary-fix.private.json`, `var/hazards/phase2/demo-geometry-observations-before-boundary-fix.json` |

LINEWORK was explicitly selected for each complete source after both candidates passed the retained automated eligibility checks. This choice and the original-invalid limitations are documented; no human reviewer was invented. Export manifests retain `releaseEligible:false`.

The first candidate exposed seven-decimal rounding in the legacy GeoJSONSeq boundary conversion. Native OGR/PostGIS checks found one coastal eligibility discrepancy. Demo conversion now preserves source doubles, with a native binary regression. The corrected candidate uses a fresh schema; the earlier candidate and incomplete product runs remain retained.

Source polygon geometry used by assessment remains unchanged. Map processing clips display geometry and masks unresolved positive-area conflicts using exact verified pair polygons. Every contributing component retains an ambiguity product when wholly masked. Exact point/line contacts remain available to the original assessment predicates without point shifts or tolerances.

## Current verification status

All automated demo completion checks passed. This establishes the local demo's engineering integrity; it does not certify evaluated coverage or public release readiness.

| Check | Result and retained evidence |
| --- | --- |
| JavaScript suite | 104/104 passed, no failures or skips |
| Native GDAL/PostGIS integration | 4/4 passed, including late evidence changes, exact precision, rollback and display-only conflict handling; additional focused map regression passed |
| Native Python export/review | 6/6 passed |
| Production fixture exclusion | 3/3 passed |
| Lint and production build | Passed |
| Actual imported geometry | Nine hazard features and original boundary match native binary geometry; typed attributes and lineage checked |
| Actual source point oracle | 63/63 point–hazard checks at 21 diagnostic/reference points; exact contributing FIDs agree with native source reads |
| Actual map products | Four generated PMTiles, approximately 24 MB total; all four hashes and decoded source properties checked; six positive-area ambiguity pairs retained, three landslide contact pairs preserved |
| Validation | `var/hazards/phase2/demo-validation.json`: passed, actual Batangas, nonsynthetic, demo, `releaseEligible:false` |
| Real desktop/mobile browser | 2/2 passed against the real API and archives; each exercised all 21 cases, location keyboard control, layers, legend, attribution, Scout and reset |
| Delivery | Real byte ranges return 206 and immutable cache headers; invalid range 416; missing archive 404. Browser observed 29 desktop and 12 mobile range responses |
| Visual inspection | Desktop/mobile assessment and source screenshots inspected; no horizontal overflow or browser page errors |

The point cases yield 49 `coverage_unverified`, eight `ambiguous_overlap` and six `outside_pilot` results across three hazards. Their classifications remain null. The corrected full product generation took 2,519 seconds on this local setup; this is an offline build measurement, not resident response latency.

The immutable product report is `var/hazards/phase2/demo-products/batangas-private-demo-20261005-v2-products-EYEEo1/products.json`, SHA-256 `fd0fbf71590d8f07c56a450d7ac6628cc1d4f844a26434055d9ea313c737d5b0`. Validation SHA-256 is `afaa5491ffc4febc0dd97dd56e89bdeb93bbc5476b79f1d37adb26e822e6181d`. Validation binds the source/export/policy identities and all archive hashes. Native observations and browser screenshots/JSON remain under `var/hazards/phase2/`; command logs and the final review ledger remain in the plan's private `.superpowers/sdd/` directory.

Automated point observations are engineering evidence. They are compared with native OGR reads of the actual selected files and the boundary, and do not constitute independent GIS sign-off. The administrative boundary bounds the demo display; it does not establish evaluated hazard coverage. Publisher dates/resolution and unresolved scenario/applicability facts remain limitations.

## Local operation

The matching automated validation report is retained. To restart the existing production application:

```powershell
npm run build
npm run hazards:demo -- --runtime var/hazards/phase2/demo-runtime.private.json --port 4180
```

The demo server binds `127.0.0.1`, uses read-only database connections to its own accepted candidate, and checks validation/product/source identities, attribution evidence and permitted use before listening. It serves matching PMTiles with byte ranges. The runtime file points to private connection configuration; never include credentials in tracked files or diagnostics.

The actual browser suite requires the already running isolated demo:

```powershell
$env:BATANGAS_BASE_URL = 'http://127.0.0.1:4180'
$env:BATANGAS_ACCEPTANCE_PATH = 'var/hazards/phase2/demo-validation.json'
npx playwright test --config playwright.batangas.config.mjs
```

The suite uses the real API and hazard archives, a production build and predetermined public demonstration coordinates. It never substitutes hazard fixtures. Native connection logging has `log_statement=none` and `log_parameter_max_length_on_error=0`; the local HTTP server does not log coordinate bodies. External basemap and address-search services retain their existing privacy considerations.

Public publication rejects demo records and context. Any later public release requires a separately authorized workflow and its public approval gates.

## Assessment indicator follow-up

The panel now exposes the mapped source level for a demo point when every contributing attribute maps to one documented display class in the matching dataset/component version. It labels this `Low (source map)`, for example, and retains the unverified-coverage caveat. The supported API classification remains null. Conflicting levels display `Ambiguous` with contributing mapped classes; no source match or an unsupported value displays `Unknown`. Source details and Scout share this presentation. The level marker reuses the hazard legend palette, with text conveying the meaning independently of color.

Fresh actual API checks at retained single-feature source-interior cases displayed flood `Low (source map)`, landslide `High (source map)` and surge `Low (source map)`. Actual desktop/mobile browser checks passed 4/4, including source-interior indicators, real archive ranges, source details, Scout and the current header location control. Screenshots are retained at `var/hazards/phase2/demo-browser/{desktop,mobile}-{flood,landslide,surge}-indicator.png`; desktop and mobile captures were inspected without horizontal overflow. Unit tests passed 107/107; production fixture exclusion passed 3/3; lint and build passed (the existing large-chunk build warning remains).

The default Batangas City and inland Lipa reference points intersect no classified features in the retained files. Their three levels remain unknown. This presentation change does not fill missing source geometry, certify evaluated coverage, or infer a safe or low classification from absence. The original geometry, release/product identities and validation outcomes above remain unchanged.

## User-authorized demo coverage bypass

The later instruction to remove the coverage guard for the demo supersedes the earlier policy of keeping all unverified API classifications null. Matching, supported source attributes now return `state: available`, their source classification, `classificationBasis: demo_source_map`, and `coverageStatus: unverified_at_point`. An assessment-level `usage: demo` discriminator is required by the contract for these results. Public source records still return `coverage_unverified`; nodata, absence, unsupported values and unresolved overlaps retain their respective rules.

The API changes do not modify source geometry or existing map archives. A new automated report, `var/hazards/phase2/demo-source-map-validation.json`, verifies all 63 hazard results across the 21 retained cases against native source observations, including 15 available source-map levels. All archive hashes and decoded samples pass. The original validation report is retained unchanged; the new runtime is `var/hazards/phase2/demo-source-map-runtime.private.json`.

Restart the updated private demo with:

```powershell
npm run build
npm run hazards:demo -- --runtime var/hazards/phase2/demo-source-map-runtime.private.json --port 4180
```

The demo does not manufacture values for the default Batangas City or Lipa points, which still intersect no classified source feature.

Verification for this amendment: JavaScript suite 110/110; focused contract/demo validation/presentation checks 16/16 after the validation change; actual desktop/mobile browser checks 4/4; lint, build and diff checks pass. The existing large-chunk build warning remains. Browser testing caught and fixed the conditional rendering of the coverage note for available source-map results. Desktop and mobile flood screenshots show the level and caveat together without horizontal overflow. Fresh real API checks returned flood Low, landslide High and surge Low at their retained single-feature interior points, all with explicit demo usage, source-map basis and unverified coverage.

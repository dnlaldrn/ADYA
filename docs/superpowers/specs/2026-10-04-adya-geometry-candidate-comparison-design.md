# ADYA geometry candidates and comparison design

Date: 2026-10-04. Status: Phase 1 implementation authorized by the user on 2026-10-04; no source acceptance or Phase 2 integration authorized.

## Purpose and authority

Produce private, reproducible repair candidates and comparison evidence for the retained Batangas flood, landslide and storm-surge geometry. Preserve unchanged originals, source attributes and feature lineage. Identify changes and ambiguity rather than claiming that a geometrically valid result establishes the publisher's intended hazard boundaries.

The user requested this specification and its accompanying implementation plan together. The user subsequently authorized inline Phase 1 implementation of both. The user does not want inquiries or recruitment of an individual to review the data: this phase requires no outreach, appointed GIS reviewer, account or external service. A local comparison packet is its deliverable, not independent GIS sign-off.

The approved [real hazard specification](2026-10-04-adya-batangas-real-hazard-data-design.md) remains authoritative for public release. This design does not remove its source, coverage, scenario, independent inspection or all-three-hazards gates. Any future change to those gates requires an explicit separate decision. No successful experiment becomes an approved source record or published release.

## Evidence and inspected architecture

The [public verification report](../../hazards/public-source-verification.md) records exact archive matches with public NOAH collection downloads and GDAL/GEOS ring self-intersections in all nine Batangas features. A feature is a potentially extensive multipart shape, not a single defect location. Existing validity diagnostics do not inventory every defect.

The repository uses Node ESM, Node's test runner, GDAL offline ingestion and PostGIS assessment. `tools/hazards/import-release.mjs` accepts reviewed single-file GeoJSON/FlatGeobuf and leaves invalid geometry subject to rejection; archive inputs are not a supported shortcut. `tools/hazards/source-review.mjs` and `server/hazards/registry.mjs` require source evidence. `shared/hazard-contract.schema.json` represents approved records and must not be used to disguise research candidates as approvals.

A workspace-contained Python/GDAL 3.9.2 environment already exists under ignored `var/hazards/tools/gdal-env`. Existing private inspection scripts use its `osgeo` bindings. The deployment importer image currently installs `gdal-bin`, not verified Python bindings; do not claim this new worker runs in that image without separate provisioning and verification.

## Alternatives and decision

1. Selected: a separate local offline candidate/comparison tool using Node orchestration and GDAL Python bindings. It does not need a running database or change the assessment service.
2. Corrected public source distributions remain preferable if subsequently established, but no suitable replacement is presently demonstrated. Discovery of one requires identity and source checks, not silent substitution.
3. Manual redrawing is excluded: it would introduce geographic interpretation beyond the retained evidence and make reproducibility harder.

Use OGR `MakeValid` with explicitly requested `METHOD=LINEWORK` and `METHOD=STRUCTURE`, retaining collapsed results with `KEEP_COLLAPSED=YES` for structure. Require GDAL >= 3.9 and GEOS >= 3.10 and verify actual method support before processing. The existing environment's precise GDAL, GEOS and Python versions are recorded at execution, never assumed from a directory name. There is no silent fallback if a method is unavailable.

Both methods use GEOS; agreement is consistency evidence, not independent corroboration. GDAL's command-line `ogr2ogr -makevalid` can remove lower-dimensional subgeometry, so the worker must retain the direct full result before any polygon-only extraction. [GDAL conversion documentation](https://gdal.org/en/stable/programs/ogr2ogr.html), [OGR MakeValid API](https://gdal.org/en/stable/api/ogrgeometry_cpp.html), [PostGIS description of repair methods and dimensional collapse](https://postgis.net/docs/ST_MakeValid.html).

## Included and excluded scope

Included: the three retained Batangas archives, every feature in the selected original shapefile layer, both candidate methods, complete attribute/lineage checks, geometry comparisons, reproducible private output and a locally viewable report.

Excluded: nationwide debris-flow/alluvial-fan repairs; class mapping or source interpretation; new coverage/nodata geometry; administrative boundary repair; live locations; production import/publication; application UI/API/schema changes; simplification, snapping, buffering, clipping, reprojection or manual edits of candidate assessment geometry. Unknown `ALLUVIAL=4`, subtype applicability and SSA4 disagreement remain separate blockers. Phase 2 acceptance/integration is outside this plan.

## Inputs and immutable lineage

Use a separate versioned research input JSON with `schemaVersion: 1`, `purpose: "geometry-research"` and an array of sources. Each source specifies `sourceId`, `hazardId` (flood/landslide/surge), relative archive path, actual archive SHA256, exact `.shp` layer member, expected CRS `EPSG:4326`, and a complete member inventory of relative path, byte size and SHA256. These are observed input assertions, not publisher approval or class meanings. Reject duplicate source IDs, missing companion `.dbf`/`.shx`/`.prj`, unlisted archive files, mismatched members, unsupported CRS and unknown configuration properties.

Original archives remain unchanged. Copy each verified archive into a newly created run directory; compare staged and original checksums before processing and original checksums again afterward. Resolve source/output paths, reject output equal to/inside the source root, and reject existing destinations, escaping paths, symlink escapes, duplicate/absolute archive member names and traversal. Read ZIP members without executing or indiscriminately extracting them. Process all selected layer features; no province-boundary intersection filter is permitted.

Lineage key: source ID + original layer name + original feature ID. Reject absent/duplicate original feature IDs. Retain original attribute values, types and nulls in a separate authoritative JSON table, including OGR field definitions (type/subtype, width and precision). Use explicit type tags and lossless textual numeric representations where ordinary JSON numbers would lose information; any serialization/type discrepancy blocks completion. Each complete candidate retains that table's attribute reference. Every decomposed geometry piece has its parent lineage key, method and piece index. Do not use piece counts as source feature counts.

## Workflow and interfaces

1. Node verifies configuration, creates an exclusive private run directory and stages byte-verified archives. It invokes an explicit Python executable using argument arrays, without shell interpolation, database credentials or network calls.
2. A GDAL Python worker verifies member inventories and CRS, records source geometry/attributes and validity diagnostics, and writes both full candidate results per source feature. Release OGR objects between features; use JSON Lines rather than accumulating a province-sized FeatureCollection in Node memory.
3. The worker computes comparisons from original linework and valid candidate geometry. Node verifies worker artifacts and attribute/lineage accounting.
4. A deterministic static report presents findings, change locations and a local comparison packet. Write the final manifest last, only after integrity checks. Failed runs retain an explicit failure record and do not carry a completed manifest.

Node entry point: `tools/hazards/geometry-research.mjs`; command: `npm run hazards:geometry-research -- --inputs <json> --source-root <private-directory> --output-root <separate-private-directory> --python <executable>`.

Input/result contracts live in `tools/hazards/geometry-research-contract.mjs`. Worker: `tools/hazards/geometry-research-worker.py`; tests use Node's existing test runner and Python's standard `unittest` with the actual GDAL environment. No Python web service or additional geometry engine is introduced.

The research result has `schemaVersion: 1`, `purpose: "geometry-research"`, `approvalStatus: "not-approved"`, `releaseEligible: false`, `runStatus` (completed/failed), `findingsStatus` (comparison-only/unresolved), input hashes, tool versions, method settings, artifact hashes and per-feature findings. There is deliberately no `approved`, `accepted` or `published` transition.

## What comparison must establish and disclose

- Complete source feature accounting, exact original attributes/types/nulls and unchanged input hashes.
- Candidate geometry type, validity, emptiness, polygon parts, holes and lower-dimensional components. Preserve full GeometryCollections, lines and points; a polygon-only view is separately identified, never a replacement for the full result.
- Original boundary segments versus candidate polygon boundaries: locate missing/added linework and distinguish noding a segment from moving it. Include collapsed line/point locations. Where comparison operations fail, record unavailable comparison evidence, not zero change.
- Between valid polygon portions of the two candidates: topological equality, symmetric-difference geometry, and new overlaps between different original source attribute groups. Do not automatically merge features or resolve overlapping classes.
- Unchanged already-valid features must remain topologically equal to their originals. Invalid originals have no trusted polygon-interior baseline: their computed area or point answers cannot certify a candidate.
- Record candidate-to-candidate point intersections at observed diagnostics and disagreement areas, with boundary/both-side probes whose coordinates and offset construction are retained. These are observations, not expected publisher truth or a resident validation set. Diagnostic points do not cover every defect; the spatial difference outputs are the broader evidence.

Store full change geometry in private GeoJSON/JSON Lines alongside the report. Metrics use the source coordinate system, explicitly labeled degrees and square degrees; they are diagnostic only. No meter-based tolerance, acceptable-area percentage, source resolution or hazard meaning is invented. Numerical failures and precision effects are explicit limitations. Algorithm disagreement, unexplained boundary change, collapsed components or incomplete comparison sets `findingsStatus: "unresolved"`; agreement never grants approval.

## Local report and visual evidence

Create `report.html`, `summary.json`, a final hashed manifest, original attribute/geometry records, full candidates, piece lineage and difference artifacts. The HTML is static and opens locally; it loads no basemap, analytics, remote scripts, fonts or tiles. Escape all source text. Provide method/color legends, original-versus-candidate outlines, comparison coordinates, and links to the full-resolution files.

Use bounded local SVG overview/detail panels from retained linework and difference geometry, documenting any display-only sampling and omitted detail. If safe rendering limits are exceeded, explicitly omit the panel and retain its downloadable full geometry; do not silently truncate evidence. Visuals and a `comparison-only` finding do not replace source meaning, complete GIS verification or proof of safety.

## Failure and completion rules

Missing runtime/method support, checksum or attribute mismatch, incomplete feature accounting, worker crash, unsupported CRS, corrupt artifacts or failed required comparison cause nonzero CLI exit and `runStatus: "failed"`. Candidate invalidity, dimensional collapse and method disagreement can be successfully reported but always remain unresolved. Failed geometry operations cannot be relabeled as completed comparisons.

Completion means a byte-verified, reproducible comparison packet for all three archives, all features and both methods, with limitations and unresolved findings reported. Reproducibility compares normalized geometry/attributes and deterministic artifacts; timestamps and run paths are recorded separately, not treated as scientific differences. No source approval, publication or release readiness follows.

## Verification and handoff

Test synthetic valid polygons, self-crossings, holes, overlaps, multipart shapes, collapsed parts, feature ID collisions, attributes/nulls, runtime failure and unsafe/mutated inputs. Actual GDAL tests must fail when unavailable rather than silently skip. Run the private original-file experiment only after software checks; keep originals private and unchanged. Inspect generated local visuals, verify artifact hashes and reproduce normalized results in a second isolated run.

Update source/acceptance reports with observed outcomes, retaining separate coverage/subtype/scenario and release gates. No inquiry or human recruitment is part of this task. Any later acceptance policy must address remaining ambiguity and explicitly revisit the original specification's review requirements before production integration.

No merge or push to main. Preserve the current dirty feature checkout and unrelated user files; no automatic staging or commits.

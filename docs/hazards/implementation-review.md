# Implementation review

One fresh-context read-only review used the executing-plans/requesting-code-review workflow. The reviewer established no Critical findings and six Important findings. All six were fixed in one pass, each with an observed failing regression before the fix:

| Finding | Regression evidence |
| --- | --- |
| Validation accepted missing outcomes and omitted products | `tests/hazards/validation.test.mjs`: complete synthetic success, original-attribute mismatch, missing outcomes, duplicate hazards and omitted inventory. |
| Overlapping predicates chose class by array order | `tests/hazards/registry.test.mjs`: approval rejected and resolver unavailable for conflicting predicates. |
| Repeated classes made invalid map expressions | `tests/hazards/map-products.test.mjs`: real MapLibre expression validator accepts deduplicated labels. Cross-component palette/order conflict contract regression also added. |
| Publication copied changed bytes | `tests/hazards/artifact-finalization.test.mjs`: staged destination and retry hashes match manifest; changed bytes never rename. |
| Manifest omitted accepted boundary/release reconciliation | `tests/hazards/publication.test.mjs`: positive mocked gate, wrong boundary, missing boundary hash, mismatched release and transaction rollback. |
| Source checksum ignored multifile sidecars | `tests/hazards/import.test.mjs`: unsupported multifile source quarantines before GDAL. Allowed self-contained bytes stage privately. |

Additional session regression rejects a different dataset version even when the response claims the pinned release ID. No second review was dispatched; the execution skill uses regression tests and a green whole suite for the fix pass.

Final evidence: `npm test` 52/52; `npm run test:e2e` 18/18; `npm run test:e2e:production` 3/3; `npm run lint`, `npm run build` and `git diff --check` pass. Build emits large-chunk warnings. Synthetic screenshots were inspected; the UI detector reported no output. PostGIS/GDAL/Docker acceptance remains blocked and is not counted as passing.

The reviewer declined actual provenance/terms/scenarios/coverage, unavailable runtime/deployment/privacy/recovery, real-release visuals/GIS equivalence, and unrelated pre-existing Earth/Duck/deleted-spec changes. These remain explicit source/operational blockers or outside-scope user changes, as recorded in the execution ledger. The source-review command typo was corrected; no reviewer Minor finding remains deferred.

Work remains uncommitted on `yrish-feature`; no merge or push occurred. Keep the ledger and briefs until the incomplete source/runtime stages can resume. The pilot acceptance and operations documents are the release handoff, not authorization to publish.

## Release-readiness follow-up

The user selected free local testing before paid hosting. Portable PostgreSQL 17.11/PostGIS 3.5.3 and an isolated conda-forge GDAL 3.9.2 environment now support actual native integration. The first run exposed equivalent WGS 84 WKT text being incorrectly rejected. The fix retains exact WKT acceptance and requires a unique full-confidence matching GDAL EPSG identification for fallback; different, uncertain, ambiguous and unidentified CRS remain quarantined.

Latest evidence: unit suite 60/60, actual GDAL/PostGIS integration 2/2 including wrong-CRS rejection and rollback/immutability, lint and diff whitespace check pass. Browser/build counts above remain the earlier software evidence; no frontend change was made in this follow-up. The private test database was stopped after verification.

One fresh-context scoped review checked the new CRS change and readiness documents only, without repeating the original implementation review. No Critical/Important findings. Deferred Minor: the manual repeat-test shell snippet should preserve pre-existing GDAL/PROJ/database environment variables through try/finally; use a dedicated test shell meanwhile. Source licensing/classification/coverage/scenario, original GIS comparison, Linux products/delivery/privacy/recovery and unrelated prior changes remain uncertified.

Original hazard mirror archives and candidate HDX administrative archive, hashes and observations are retained privately. None is approved. See [the GIS review packet](gis-review-packet.md), [local testing](local-testing.md) and [runtime decision](decisions/002-local-release-verification.md). No commits, merge, push or public deployment occurred.

## Docker staging follow-up

The deferred manual-instruction issue is now corrected: the repeat-test snippet preserves PATH, GDAL_DATA, PROJ_DATA and TEST_DATABASE_URL in try/finally and checks native command failures. Linux staging evidence is recorded in [the runtime report](linux-staging-evidence.md). No new independent code review was performed in this operations follow-up; original approvals and public release gates remain incomplete.

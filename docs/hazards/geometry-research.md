# Private geometry comparison

This offline command produces research candidates and comparison evidence. Every result is `geometry-research`, `not-approved`, and `releaseEligible: false`. It does not approve a source or change the production importer, registry, map products or frontend fixtures.

Use Node and an explicit Python executable with GDAL >= 3.9, GEOS >= 3.10 and working `osgeo` bindings. The worker verifies actual method support with nested-shell and collapse fixtures. It requests `METHOD=LINEWORK` and `METHOD=STRUCTURE,KEEP_COLLAPSED=YES`; neither method falls back to another. Both use GEOS, so agreement is consistency evidence, not independent corroboration. The [OGR Python API](https://gdal.org/en/stable/api/python/vector_api.html) documents the geometry operations used.

```powershell
$env:PATH = "$PWD/var/hazards/tools/gdal-env/Library/bin;$env:PATH"
$env:PROJ_DATA = "$PWD/var/hazards/tools/gdal-env/Library/share/proj"
$env:PROJ_LIB = $env:PROJ_DATA
npm run hazards:geometry-research -- --inputs var/hazards/research/2026-10-04/geometry-comparison/inputs.json --source-root var/hazards/research/2026-10-04/public-verification --output-root var/hazards/research/2026-10-04/geometry-comparison/runs --python "$PWD/var/hazards/tools/gdal-env/python.exe"
```

These environment changes apply only to the current process tree. They avoid the locally inherited PostgreSQL PROJ database, whose layout is incompatible with the workspace runtime. No global environment or service change is required. The Docker importer image has no verified support for this worker.

Inputs use `schemaVersion: 1`, `purpose: "geometry-research"` and exactly one source for each hazard. Each source has a unique `sourceId`, `hazardId`, relative `.zip` `archive`, archive `sha256`, exact `layerMember`, `expectedCrs: "EPSG:4326"` and complete `members` with `path`, `bytes`, `sha256`. Use actual retained inventories; filenames are not authority. Unknown properties, omitted companions, unsafe paths, duplicate members and mismatched bytes fail.

The output root must be separate from the source root. Each invocation creates an exclusive `run-*` directory and stages byte-verified archive copies. Repeated invocations retain earlier results. The worker processes every selected-layer feature without an administrative-boundary filter. Original and staged archive hashes are checked after execution. A failed operation exits nonzero and leaves `failure.json`; it cannot produce a completed manifest.

`attributes.jsonl` is the authoritative attribute table. It retains OGR field definitions, types/subtypes, widths, precision, null/unset states and values. Integers use decimal strings, real values use lossless hexadecimal floating-point strings, and list/date/binary types retain explicit representations. Geometry rows use a source/layer/original-FID reference to that table. Complete results remain in `candidates.jsonl`; `pieces.jsonl` identifies each piece with parent lineage, method and piece index. Piece counts are not source feature counts.

Geometry serialization reads native coordinates directly and uses Python's round-trip float encoding, followed by exact ISO WKB comparison after JSON decoding. Default OGR JSON formatting loses coordinate precision, and even its 17-significant-figure setting rounded an observed flood coordinate during the initial actual run. This failed safely and is covered by a regression. Measured geometry is rejected because GeoJSON would lose M ordinates; unsupported geometry types fail instead of being linearized. Ordinary source/candidate coordinates are not rounded, simplified or snapped.

`originals.jsonl`, `comparisons.jsonl` and `changes/*.geojson` retain the original geometry, full added/missing linework, collapsed components, polygon-only views, method symmetric differences and raw attribute-group overlaps. Invalid originals supply boundary evidence, never expected polygon-interior answers. When both original features are valid, new overlap can be compared with their original overlap baseline; otherwise whether an overlap is new remains unknown. No classification or severity is chosen automatically.

Point observations retain coordinates and construction. Boundary probes use a segment midpoint plus/minus its normal divided by 1024; this is a recorded observation distance, not a tolerance or source resolution. Diagnostic points and disagreement observations do not inventory every defect. Length and area metrics are source degrees and square degrees, not physical distances or areas. Floating-point effects are not suppressed by snapping, buffering or an acceptance percentage.

Open `report.html` locally. It contains no remote assets or executable scripts. Overview and detail SVG panels disclose display-only sampling, local selection and panel omissions; full geometry is always retained. An omitted panel is not missing underlying evidence. `summary.json` contains deterministic research content; `manifest.json` is written last and records retained-file hashes, software hashes and run metadata. Compare deterministic artifact hashes and tool/settings/input identities between independent run directories; timestamps and absolute run paths are not scientific differences.

All candidate collapse, emptiness, invalidity, method disagreement, boundary change and unresolved overlap remains visible. Required comparison failure prevents completed status; completed/unresolved is a successful evidence packet with unresolved findings, never accepted repair.

No inquiry, recruitment or appointed independent GIS review occurs in this workflow. Coverage/nodata, alluvial value 4, subtype applicability, source/class/terms review, SSA4 overview disagreement, boundary review and the approved all-three-hazards release gates remain separate. Phase 2 needs a separately reviewed acceptance and integration design.

Verification commands:

```powershell
node --test tests/hazards/geometry-research*.test.mjs
& ./var/hazards/tools/gdal-env/python.exe -m unittest discover -s tests/geometry_research
npm test
npm run lint
git diff --check
```

## Observed original-file attempts, 2026-10-04–05

The actual retained inventories and archive hashes were verified before input preparation. Each selected layer has three original features (nine total), an acquisition sanity check rather than a coverage claim. Runtime: Python 3.13.15, GDAL 3.9.2, GEOS 3.13.0; both explicit methods and collapse retention verified.

| Archive | Original SHA256 |
| --- | --- |
| `publisher-batangas-flood.zip` | `af412a6817e376c7c77c2ced24d10dce07491082fcbee7dae748d5409a0b56d7` |
| `publisher-batangas-landslide.zip` | `8051655528d4b396549bc20bce745403f8c246e1f14e256600f8c4e84e417a10` |
| `publisher-batangas-surge.zip` | `c9a640c80d4a63d67acce611aacd6d482be387f2e01cb09b5e6c46dabc5af46f` |

Private output root: `var/hazards/research/2026-10-04/geometry-comparison/`. `inputs.json` derives exact layer/member names and hashes from `publisher-additional-archives-acquisition.json` and `publisher-landslide-acquisition.json`; it does not infer them from the plan.

Runs `run-6XFTeE` and `run-aqJ4jm` both failed with GDAL `bad allocation` during the first flood feature's repair. They ran concurrently in separate directories; this increased resource pressure. Each retained one lossless original geometry and authoritative attribute row, with zero completed candidate, piece or comparison rows. Both have failed/unresolved/non-approved records and no completed summary, report or manifest. No method-agreement, boundary-change, collapse or overlap result can be inferred from this failure.

An independent Python integrity check recomputed original/staged hashes and every retained deterministic partial-file hash. The two attempts have identical partial artifacts, settings and recorded runtime versions. `failed-reproducibility.json` retains that evidence. These failed attempts establish no candidate reproducibility; matching failed artifacts do not satisfy the all-feature/all-method completion requirement.

Single-worker run `run-zLnW9j` subsequently completed. It retains all nine original features, 18 full candidates and 1,758,512 lineage-linked pieces. Independent SHA256 recomputation verified all 112 manifest artifacts and the unchanged original archive hashes; `first-integrity.json` retains the check. The complete originals were processed without an administrative-boundary filter.

| Source | Features | Candidates | Pieces | Per-feature method polygon agreement |
| --- | ---: | ---: | ---: | --- |
| Flood | 3 | 6 | 1,053,660 | All three equal |
| Landslide | 3 | 6 | 673,822 | All three equal |
| Surge | 3 | 6 | 31,030 | All three equal |

Every candidate is valid and nonempty. Each feature's polygon symmetric difference is empty with area zero; both methods have empty added/missing boundary linework and no retained collapsed components. All nine originals are invalid: original polygon equality and original-overlap baselines remain unknown. The 36 recorded point observations are diagnostics, not a source validation set.

All nine distinct-attribute feature pairs have nonempty intersections under both methods (18 retained records). Flood and surge intersections have positive area; landslide intersections have area zero and must not be described as positive-area class conflicts. All raw contributing attributes and complete intersection geometry are retained. Whether any intersection was newly introduced is unknown because neither original in each pair is valid. Polygon agreement does not select a class, establish coverage or resolve boundary ownership. The overall packet is **completed/unresolved/not-approved**, with `releaseEligible: false`.

The second sequential attempt, `run-S8JFy0`, stopped before completing the first source. It retains three lossless originals, six full flood candidates, 1,048,449 complete piece rows and two feature comparisons. An independent streamed-byte check found every retained JSONL file identical to the corresponding prefix of `run-zLnW9j`; the original/staged archives, software hashes, settings and runtime versions also match. `interrupted-reproducibility.json` records this partial reproduction. It did not satisfy the full repetition requirement; a subsequent fresh run did, as recorded below.

The worker retained an empty error message in `worker-result.json`, with no exception class/traceback. Its parent command session became unavailable before automated failure finalization, so no CLI exit code or `failure.json` was retained. The cause is unknown; it must not be relabeled as the earlier known GDAL allocation error. No completed summary, report or manifest exists for this attempt. A separately labeled, independently written `interruption.json` records failed/unresolved/non-approved status and the observation limitations without changing any geometry artifact. This attempt remains incomplete and is not used as a completed reproduction.

Fresh single-worker run `run-ASRxa3` completed all nine features and source-level checks with the same scientific software, inputs and settings. On 2026-10-05, independent Python SHA256 recomputation verified every retained artifact in both completed runs, rechecked original archives, and compared runtime versions, tool hashes, settings, feature/attribute/lineage accounting and findings. **All 112 deterministic artifact hashes match exactly**, including full originals/candidates/pieces, all comparison/intersection geometry, staged inputs, worker results, summaries and reports. `reproducibility.json` retains the independent findings. No unexplained deterministic difference or input mutation was found; timestamps and absolute run directories differ as expected. The two completed packets establish reproducibility of this comparison, not source correctness or accepted repair.

The complete private packet is `runs/run-zLnW9j/report.html`, reproduced at `runs/run-ASRxa3/report.html`. Both are completed/unresolved/not-approved with false release eligibility. Earlier failures and the interrupted attempt remain preserved separately. Phase 1 implementation/reproduction/inspection is complete; Phase 2 needs a separately reviewed acceptance/integration design, including resolution of raw-group intersections and all existing source/coverage/scenario/boundary/GIS gates.

Earlier private failures are preserved: `run-SyfCmx` caught OGR coordinate rounding before repair; `run-v0W6uW` and `run-yBY01C` were intentionally stopped while completing the software/review pass. They are not successful experiment results.

Final software verification on 2026-10-05: 14 targeted Node checks, 18 actual GDAL Python checks, 74 full Node unit checks; lint and `git diff --check` exit successfully. Tests cover actual Node/worker packet creation and retained hashes, failed runtime exit, unsafe/mutated inputs, lossless coordinates/attributes, full collapse retention, valid-original equality, candidate differences/observations, raw-group overlap baselines, missing evidence and late finalization failures. GDAL tests run without skipping unavailable bindings. Changes remain uncommitted in the existing checkout.

One fresh-context software reviewer found three Important issues (coordinate serialization precision, incomplete comparison accounting, and late failed-run completion artifacts), all addressed with failing regressions before fixes. Actual flood-coordinate rounding exposed by execution received its own regression and lossless native serialization fix. There were no Critical findings or deferred Minor findings. The reviewer did not claim actual Batangas outcomes, reproducibility or independent GIS approval.

Report QA: PASS for escaped/local-only evidence, bounded panels, keyboard details/focus and responsive layout. Chrome inspected the complete `run-zLnW9j` report at 1280×900 and 390×844: no overflow, page errors or remote requests; all 110 artifact links resolved, all nine details controls worked and keyboard focus remained visible. All 18 panels rendered. Desktop/mobile views and representative overview/detail panels for each hazard were inspected. Overviews are explicitly sparse segment samples; local detail selections and full-geometry links are readable. No underlying geometry was omitted. `report-inspection/inspection.json` and screenshots retain this evidence. The Impeccable detector returned no findings. This agent inspection is not independent GIS sign-off.

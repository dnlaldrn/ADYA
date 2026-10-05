# ADYA Geometry Candidates and Comparison Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The user authorized inline implementation on 2026-10-04. Phase 1 software, complete original-source experiments, independent reproducibility, report inspection and final verification are complete as of 2026-10-05. No source acceptance or Phase 2 integration is authorized.

**Goal:** Produce private, reproducible Batangas geometry candidates and comparison evidence without approving sources or changing production behavior.

**Architecture:** A Node ESM command stages verified archive bytes and invokes an explicit GDAL Python worker. The worker retains full repair outputs and computes comparisons; a static local report and hashed research manifest preserve lineage and unresolved findings. Existing source/import/publication gates remain unchanged.

**Tech Stack:** Existing Node ESM, `node:test`, Node filesystem/crypto/child_process APIs, Python standard library/unittest and workspace GDAL Python bindings (GDAL >= 3.9, GEOS >= 3.10). No new database, geometry package, web service or product dependencies.

**Spec:** [Geometry candidates and comparison design](../specs/2026-10-04-adya-geometry-candidate-comparison-design.md), authorized for Phase 1 implementation alongside this plan; no source acceptance or Phase 2 integration authorized.

## Global constraints

- No inquiries, registrations, contact forms, recruitment or external services.
- Phase 1 only: comparison output is not independent GIS sign-off, source approval or release eligibility.
- Preserve unchanged originals, exact source attributes/types/nulls and feature lineage.
- No simplification, snapping, buffering, clipping, reprojection or manual edits of candidate assessment geometry.
- Compare explicit `METHOD=LINEWORK` and `METHOD=STRUCTURE`; structure uses `KEEP_COLLAPSED=YES`. No unsupported-method fallback.
- Require GDAL >= 3.9 and GEOS >= 3.10; record actual versions and verify method support.
- Keep full collapsed/collection results; polygon-only views are separately identified.
- No invented thresholds, classification meanings, coverage, source resolution or scenario equivalence.
- All results have `purpose: "geometry-research"`, `approvalStatus: "not-approved"`, `releaseEligible: false`.
- Existing public-release gates remain unchanged. No merge/push, automatic staging/commits or unrelated edits.

## Review focus

1. Worker reads different bytes than verified inputs: exclusive staging and post-run hash checks reject mutation (Tasks 1/4).
2. Attribute coercion or duplicate source IDs/FIDs disconnects pieces from source values: reject discrepancies rather than invent identity (Tasks 1/2).
3. Repair outputs include collapsed lines/points: preserve complete results and mark unresolved (Task 2).
4. Invalid-original overlay throws or produces misleading area values: use linework and valid-candidate comparisons, never fabricated zero differences (Task 3).
5. Geometry agreement or a successful worker exit becomes approval: immutable non-approval flags and failure-artifact checks prevent this (Task 4).

## Repository grounding and file ownership

Inspected existing: `tools/hazards/files.mjs` (`sha256`, `containedFile`, `verifiedFile`, `argumentsFrom`), `import-release.mjs`, `source-review.mjs`, `server/hazards/registry.mjs`, `shared/hazard-contract.schema.json`, `tests/hazards/import.test.mjs`, `package.json`, `eslint.config.js`, `.gitignore`, `deploy/importer.Dockerfile` and private `inspect-batangas-geometry.py`.

The importer uses reviewed single-file GeoJSON/FlatGeobuf, Node child-process argument arrays and PostGIS validity constraints. The registry schema is for approved records. Do not extend those files in this phase. Existing `npm test` includes `tests/hazards/*.test.mjs`; lint covers new ESM tools. Python tests need a separate explicit command. `var/hazards/` is already ignored.

Create:
- `tools/hazards/geometry-research-contract.mjs`: research input/result validation.
- `tools/hazards/geometry-research.mjs`: verified staging, worker orchestration and manifest finalization.
- `tools/hazards/geometry-research-worker.py`: GDAL inventory, candidate generation and comparison CLI.
- `tools/hazards/geometry_candidates.py`: feature processing/lineage, importable by worker and tests.
- `tools/hazards/geometry_comparison.py`: linework/candidate comparison functions.
- `tools/hazards/geometry-research-report.mjs`: static escaped HTML and bounded SVG views.
- `tests/hazards/geometry-research.test.mjs`, `geometry-research-report.test.mjs`.
- `tests/geometry_research/test_candidates.py`, `test_comparison.py`.
- `docs/hazards/geometry-research.md`: local commands, interpretation and limitations.

Modify only `package.json` for the new command and hazard status documentation after actual observations. No dependency installation or lockfile changes are planned. Design/plan documents are drafts until reviewed; do not mark planned checks as passed.

## Shared interfaces and artifact contract

`validateResearchInputs(value): ResearchInputs` returns validated schema-version-1 configuration or throws. `sources[]` entries contain `{sourceId,hazardId,archive,sha256,layerMember,expectedCrs,members:[{path,bytes,sha256}]}`. Require exact keys, unique safe source IDs, one flood/landslide/surge source each, `.shp` plus required companions, and `expectedCrs: "EPSG:4326"`.

`runGeometryResearch({inputsPath,sourceRoot,outputRoot,python}, {executeWorker}): Promise<ResearchResult>` consumes configuration, stages files and creates an exclusive run directory. `executeWorker(python,args): Promise<{exitCode,stdout,stderr}>` uses `execFile` argument arrays with bounded diagnostic capture; worker data travels through files, not stdout buffers. A failed result makes the CLI exit nonzero.

Python worker CLI: `python tools/hazards/geometry-research-worker.py --inputs <staged-inputs.json> --output <run-directory>`. It writes `worker-result.json`, `attributes.jsonl`, `originals.jsonl`, `candidates.jsonl`, `pieces.jsonl`, `comparisons.jsonl`, `visual-data.json` and per-feature change GeoJSON files. JSON Lines rows carry `sourceId`, `layer`, `featureId`, and (where relevant) `method` and `pieceIndex`. Geometry row attributes reference the authoritative attribute row, which retains OGR field definitions and typed values (lossless textual numeric representations when JSON numbers are insufficient). `visual-data.json` contains bounded panel linework, extents, legends and explicit sampling/omission notices; its panels never replace full geometry. `worker-result.json` contains tool versions, settings, feature accounting, artifact paths and comparison failures; it cannot set approval flags.

`validateResearchResult(value): ResearchResult` requires schema version, fixed purpose/non-approval flags, run/findings status, input hashes, versions/settings, feature findings and artifact hashes. `renderResearchReport(result, visualData): string` returns escaped local HTML. Visual data comes from bounded original/candidate/change linework generated by the worker; full geometry remains separate.

`ResearchResult.runStatus`: completed/failed. `findingsStatus`: comparison-only/unresolved. All operational failures produce failed/unresolved; reported candidate invalidity, collapse, disagreement or unexplained changes produce completed/unresolved if every required comparison itself completed. Comparison-only is never an acceptance verdict.

### Task 1: Research contracts and immutable staging

**Files:** Create contract module, orchestrator and `tests/hazards/geometry-research.test.mjs`. Reuse `tools/hazards/files.mjs` where its semantics fit; stream archive copying/hashing rather than buffering complete archives.

**Interfaces:** Implements `validateResearchInputs` and the staging portion of `runGeometryResearch`; worker stub consumes the staged configuration defined above.

- [x] **Step 1: Write failing Node tests.** Assert duplicate/unknown IDs/keys, non-4326 declarations and absent companions reject; existing output destinations, source/output overlap, traversal and symlink escapes reject. A mutated staged archive rejects before worker execution; original file bytes stay identical.
- [x] **Step 2: Run `node --test tests/hazards/geometry-research.test.mjs`.** Expect failure because new exports do not exist, not a syntax/runtime setup error.
- [x] **Step 3: Implement validation and exclusive staging.** Verify archive SHA256 against config, stage under a new private run directory, freeze staged config and record original/staged hashes. Reject path escapes and never overwrite/delete inputs. Archive-member verification belongs to Task 2; do not infer inventory from filename.
- [x] **Step 4: Rerun the targeted Node tests.** Expect all staging/contract assertions to pass.
- [x] **Step 5: Record scoped changes and test evidence.** Preserve unrelated dirty work; do not commit automatically.

### Task 2: Actual GDAL candidate worker and lineage

**Files:** Create worker, `geometry_candidates.py`, `tests/geometry_research/test_candidates.py`.

**Interfaces:** `inspect_runtime(): dict` returns Python/GDAL/GEOS versions and verified method availability. `process_source(source, output_dir): dict` verifies ZIP members/CRS and writes original/attribute/full-candidate/piece rows. `make_candidates(geometry): dict` returns the full linework and structure results, retaining collapsed components. Worker uses the shared on-disk contract.

- [x] **Step 1: Write failing Python tests with synthetic in-memory OGR features and temporary ZIP fixtures.** Valid polygon returns equal candidates; self-crossing yields valid representations without attribute changes; collapsed geometry remains recorded; all pieces link to parent; null/string/numeric attributes retain types and field definitions, including an integer beyond JavaScript's safe range. Duplicate/missing FIDs, corrupt/unlisted/missing members and unsupported CRS reject. Test method-support failure explicitly.
- [x] **Step 2: Run `<GDAL-python> -m unittest discover -s tests/geometry_research -p test_candidates.py`.** Expect missing-module failures initially. Missing GDAL is an environment blocker, never a passing skip.
- [x] **Step 3: Implement runtime checks and verified archive reads.** Use Python `zipfile` for complete member inventory/hashes; reject absolute/traversing/duplicate names and symlink members. Open the verified shapefile via OGR `/vsizip/`, assert exactly the configured layer and CRS equivalent to EPSG:4326, and iterate all features. Do not repair or filter administrative/coverage boundaries.
- [x] **Step 4: Implement full candidate retention.** Use explicit OGR MakeValid options, release native objects between features and write JSON Lines incrementally. Preserve original geometry/attribute records; decompose collection outputs into lineage-indexed pieces without dropping anything. Flag empty, invalid or collapsed candidates as unresolved.
- [x] **Step 5: Rerun Python candidate tests with actual GDAL.** Expect feature accounting, retention and input-rejection tests to pass; record actual runtime versions.
- [x] **Step 6: Record scoped changes and actual-runtime evidence.** Do not claim source approvals or deployment-image support.

### Task 3: Boundary, candidate and overlap comparisons

**Files:** Create `geometry_comparison.py` and `tests/geometry_research/test_comparison.py`; extend worker output generation.

**Interfaces:** `compare_feature(original, candidates, lineage, output_dir): dict` writes difference artifacts and returns validity/type/count/linework/equality/findings/probe evidence. `compare_source_overlaps(feature_rows, output_dir): list` reports candidate overlaps between different raw-attribute groups. All coordinates and metrics use labeled source units.

- [x] **Step 1: Write failing actual-GDAL tests.** Cover noded-but-unmoved edges, bow-tie method differences, holes, multipart/islands, retained collapsed lines/points and differing-class overlaps. Assert invalid-original area/point output is never used as expected truth; comparison exceptions produce failed comparison evidence, not zero differences. Already-valid unchanged fixtures have equal topology and no unexplained boundary movement.
- [x] **Step 2: Run `<GDAL-python> -m unittest discover -s tests/geometry_research -p test_comparison.py`.** Expect missing comparison exports before implementation.
- [x] **Step 3: Implement linework and valid-candidate comparisons.** Compare original segments with candidate polygon boundaries using noded linework; retain added/missing geometry and collapsed locations. Compute symmetric differences only between valid candidate polygon portions. Preserve full candidates separately. Do not use buffering, snapping or numeric acceptance thresholds to suppress differences.
- [x] **Step 4: Implement point observations and source-level overlaps.** Probe retained diagnostics and method-difference locations plus boundary/both-side positions; record coordinates, offsets and construction. Collect raw contributing attributes without selecting severity. Record every failed comparison and incomplete probe as such; findings do not establish coverage or authoritative classifications.
- [x] **Step 5: Rerun both Python test files.** Expect all geometry cases to pass; output names/lineage match Task 2's contract.
- [x] **Step 6: Record changes and evidence.** Document square-degree metrics as diagnostic only, not physical areas or tolerances.

### Task 4: Private CLI, integrity finalization and static report

**Files:** Complete orchestrator/contract, create report module and report tests, modify `package.json` with `hazards:geometry-research` pointing to `node tools/hazards/geometry-research.mjs`.

**Interfaces:** Completes `runGeometryResearch`, `validateResearchResult` and `renderResearchReport` from the shared contract. Creates final `manifest.json`, `summary.json`, `report.html` only after checks; failed runs get `failure.json` and no completed manifest.

- [x] **Step 1: Extend failing Node tests.** Worker crash/missing runtime/artifact corruption/input mutation and attribute lineage mismatches cause failed/unresolved and nonzero CLI exit. Worker-supplied approval flags reject. Completed agreement still has not-approved/false eligibility. A staged output cannot overwrite a source. Test HTML injection, no remote asset references and explicit omitted-panel notices.
- [x] **Step 2: Run `node --test tests/hazards/geometry-research*.test.mjs`.** Expect new finalization/report assertions to fail before implementation.
- [x] **Step 3: Implement explicit worker invocation and accounting checks.** Use executable/argument arrays, fixed allowed CLI arguments, private file outputs and bounded logs. Verify artifact hashes, original/staged hashes after run, feature/attribute/piece accounting and worker completeness. Required comparison failures prevent completed status. Preserve partial failure evidence without publishing it.
- [x] **Step 4: Implement the static report.** Render source summaries, per-feature diagnostics, candidate settings, comparisons/limitations and links to full geometry. Produce bounded SVG overview/detail panels; record display-only sampling/omissions. Escape source labels, embed no remote assets and mark every page comparison-only/not-approved.
- [x] **Step 5: Write the manifest last.** Hash retained files and tool/settings/input/normalized-output identities. Keep timestamps/run paths outside deterministic comparisons. Repeated runs use distinct directories and must not modify prior results.
- [x] **Step 6: Run targeted Node/Python checks, `npm test` and `npm run lint`.** Expect relevant and existing unit checks to pass; do not run browser/build suites solely for an offline tool with no UI changes unless new concerns justify them.
- [x] **Step 7: Record scoped verification evidence.** Never invoke hazards:review/import/tiles/validate/publish as part of this command.

### Task 5: Private Batangas experiment, reproducibility and handoff

**Files:** Create `docs/hazards/geometry-research.md`; update `public-source-verification.md`, `source-coverage-report.md`, `pilot-acceptance.md`, `gis-review-packet.md` with actual results only. Inputs/results stay under ignored `var/hazards/`.

**Interfaces:** Uses Tasks 1–4 unchanged; prepares config from actual retained acquisition inventories. It produces a comparison packet, not an approved registry record.

- [x] **Step 1: Verify execution prerequisites.** Check actual local Python/GDAL/GEOS and both methods. Use the workspace micromamba environment if needed; no global PATH/service changes and no Docker binding assumptions. Read existing private acquisition inventories and verify all source hashes before building input JSON.
- [x] **Step 2: Prepare exact original inputs.** Use `publisher-batangas-flood.zip`, `publisher-batangas-landslide.zip`, `publisher-batangas-surge.zip` under `var/hazards/research/2026-10-04/public-verification/`. Obtain exact layer/member names/hashes from retained inventories, not this plan's guesses. Require expected original feature counts 3/3/3 only as observed acquisition sanity checks, not dataset coverage claims.
- [x] **Step 3: Run the experiment in a separate private output root.** Run `npm run hazards:geometry-research -- --inputs <actual-private-json> --source-root <public-verification-root> --output-root <separate-private-root> --python <verified-GDAL-python>`, in the verified environment. Expect either a complete non-approved report or explicit failed diagnostics; do not assume the real sources will pass repair/comparison.
- [x] **Step 4: Reproduce in a second isolated run.** Compare normalized geometry, attributes, lineage, settings and deterministic artifact hashes. Explain any differences; input mutation or unexplained deterministic mismatch blocks this task's completion. Timestamps/directory paths may differ and are not geometry differences.
- [x] **Step 5: Inspect local visuals and integrity.** Open the generated report locally, inspect readable overview/detail panels and limitations, and independently recompute file hashes. This agent inspection is not an appointed human GIS review or source sign-off. Validate full artifacts even when panels omit detail.
- [x] **Step 6: Document actual outcomes and commands.** Record every unresolved change/collapse/disagreement and separate coverage/subtype/scenario gates. Explain no inquiry/recruitment occurred and existing release-review requirements were not waived. Preserve the original archive hashes and old evidence.
- [x] **Step 7: Run final checks.** Run targeted Node tests, actual Python tests, `npm test`, `npm run lint` and `git diff --check` once after final changes. Record outputs; do not claim public release, independent GIS approval or accepted repair.
- [x] **Step 8: Present the packet and remaining decisions to the user.** Phase 2 requires a separately reviewed acceptance/integration design. Keep all private candidates out of the registry, published products and frontend fixtures.

## Self-review and implementation boundary

Spec coverage: immutable inputs/contracts → Task 1; actual GDAL/archive verification/complete candidates → Task 2; linework/differences/probes/overlaps → Task 3; non-approval/failure/visual/integrity contracts → Task 4; original-file experiment/reproducibility/status documentation → Task 5. Review-focus failures have named assertions in owning tasks. All shared signatures and artifact names are defined here. No source interpretation or public release claim is implemented.

The user authorized this plan and its companion design for inline Phase 1 implementation on 2026-10-04. Two completed all-feature packets (`run-zLnW9j` and `run-ASRxa3`) have identical hashes for all 112 deterministic artifacts, independently verified on 2026-10-05. Earlier failed/incomplete attempts remain preserved. Both packets are unresolved/not-approved and do not establish accepted repair or release eligibility. See [actual outcomes](../../hazards/geometry-research.md). Preserve the user's previously selected inline execution method after approval; do not recruit a data reviewer, contact anyone, stage unrelated work, merge or push.

Final checks on 2026-10-05: targeted Node 14/14, actual GDAL Python 18/18, full Node 74/74; lint and `git diff --check` exit 0. Existing README line-ending warning only. Report desktop/mobile, keyboard/local links and representative panels inspected; all 112 artifact hashes independently checked in both complete runs. Changes remain uncommitted in the existing checkout.
